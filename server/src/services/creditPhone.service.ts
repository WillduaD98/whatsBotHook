// Corrección del teléfono de un crédito desde la Cartera (spec-41): quién más usa el número, la decisión (409 o
// cambiar), la escritura del crédito y de su perfil del piloto y el registro de quién y cuándo (CreditPhoneChange).
//
// Carrera conocida (spec-41 D2, aceptada): el chequeo de "otro crédito activo ya lo usa" NO es atómico. No hay índice
// único sobre `Credit.waId` porque una renovación repite el teléfono a propósito; si dos personas ponen el mismo número
// en dos créditos distintos al mismo tiempo, los dos pueden pasar el chequeo. El perfil del piloto sí tiene `waId`
// único: ahí una carrera termina en error de llave duplicada (500) después de cambiar el crédito.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { panelActor } from "../mappers/changeActor.mapper.js";
import { decideCreditPhoneChange } from "../mappers/creditPhone.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { Credit } from "../models/Credit.js";
import { CreditPhoneChange } from "../models/CreditPhoneChange.js";
import type { CreditLean } from "../types/credit.types.js";
import type {
  CreditPhoneChangeInput,
  EditedCreditPhoneLean,
  EditedPhonesLookupInput,
  PhoneOwners,
  PhoneOwnersLookupInput,
  ProfileCreditLean
} from "../types/creditPhone.types.js";
import type { CreditNameLean } from "../types/renovacion.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { normalizeTo, waIdVariants } from "../utils/normalize.js";

/** Lo único que se lee de un crédito para comparar personas (la forma de `CreditNameLean`). */
const NAME_PROJECTION = { numeroCredito: 1, nombre: 1 } as const;

/**
 * Quién más usa el teléfono (en sus dos formas, 52 y 521): los nombres de otros créditos activos con él y el perfil
 * del piloto de otro crédito que ya lo tiene, con el nombre de su crédito si sigue activo.
 */
async function readPhoneOwners(input: PhoneOwnersLookupInput): Promise<PhoneOwners> {
  const waId = { $in: waIdVariants({ waId: input.waId }) };
  const numeroCredito = { $ne: input.numeroCredito };
  const [others, profile] = await Promise.all([
    Credit.find({ waId, activo: true, numeroCredito }, NAME_PROJECTION).lean<CreditNameLean[]>(),
    ClienteCredito.findOne({ waId, numeroCredito }, { numeroCredito: 1 }).lean<ProfileCreditLean>()
  ]);
  const otherCreditNames = others.map((credit) => credit.nombre);
  if (!profile) return { otherCreditNames, owner: { kind: "NONE" } };
  const profileCredit = await Credit.findOne({ numeroCredito: profile.numeroCredito, activo: true }, NAME_PROJECTION).lean<CreditNameLean>();
  return { otherCreditNames, owner: { kind: "OTHER", creditName: profileCredit?.nombre ?? null } };
}

/**
 * Corrige el teléfono de un crédito activo (spec-41). El mismo número que ya tiene → no cambia nada ni deja registro.
 * Si el número es de otra persona → 409 `TELEFONO_EN_USO`; sin crédito activo → 404. Orden (D1, sin transacción): el
 * crédito (con `phoneEditedAt`, para que el CSV ya no lo pise), su perfil del piloto si se mueve, y al final el
 * registro inmutable. Si falla un paso posterior, sube como 500 (falla nuestra, §9). Ver la carrera arriba.
 */
export async function changeCreditPhone(input: CreditPhoneChangeInput): Promise<void> {
  const { numeroCredito, waId, now } = input;
  const credit = await Credit.findOne({ numeroCredito, activo: true }).lean<CreditLean>();
  if (!credit) throw new PortfolioError({ portfolioCode: "CREDITO_NO_ENCONTRADO" });
  if (credit.waId && normalizeTo({ waId: credit.waId }) === waId) return;
  const decision = decideCreditPhoneChange({ creditName: credit.nombre, ...(await readPhoneOwners({ numeroCredito, waId })) });
  if (decision.kind === "IN_USE") throw new PortfolioError({ portfolioCode: "TELEFONO_EN_USO" });
  await Credit.updateOne({ _id: credit._id }, { $set: { waId, phoneEditedAt: now } });
  const moved = decision.moveProfile ? await ClienteCredito.updateOne({ numeroCredito }, { $set: { waId } }) : null;
  const profileMoved = (moved?.matchedCount ?? 0) > 0;
  const actor = panelActor({ username: input.username });
  await CreditPhoneChange.create({ numeroCredito, from: credit.waId ?? null, to: waId, profileMoved, actor, at: now });
}

/**
 * El teléfono corregido a mano de los créditos de una lista que lo tienen (WD 2A), en UNA consulta; la carga del CSV
 * lo usa para no pisarlo. Sin números no se consulta.
 */
export async function readEditedPhones(input: EditedPhonesLookupInput): Promise<ReadonlyMap<string, WaId>> {
  if (input.numerosCredito.length === 0) return new Map();
  const credits = await Credit.find(
    { numeroCredito: { $in: [...input.numerosCredito] }, phoneEditedAt: { $ne: null }, waId: { $type: "string" } },
    { numeroCredito: 1, waId: 1 }
  ).lean<EditedCreditPhoneLean[]>();
  return new Map(credits.flatMap((credit) => (credit.waId ? [[credit.numeroCredito, credit.waId] as const] : [])));
}
