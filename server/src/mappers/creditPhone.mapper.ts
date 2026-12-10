// Reglas puras de la corrección del teléfono de un crédito (spec-41), sin BD: leer el cuerpo de la petición, decidir
// si el número es de otra persona (409) o se cambia y si el perfil del piloto se mueve, y ajustar las filas del CSV
// para que no pisen un teléfono corregido a mano (WD 2A).
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { creditPhoneBodySchema } from "../schemas/portfolio.schema.js";
import type {
  CreditPhoneBody,
  CreditPhoneBodyInput,
  CreditPhoneDecision,
  CreditPhoneDecisionInput,
  EditedPhonesRowsInput,
  SamePersonNameInput
} from "../types/creditPhone.types.js";
import type { CreditCsvLoadRow } from "../types/credit.types.js";
import { normalizeCreditNumber, normalizeText } from "../utils/normalize.js";
import { parseWaId } from "./creditsCsv.mapper.js";

/**
 * Cuerpo de "Corregir teléfono": un texto con tope que, normalizado con la misma regla del CSV (`parseWaId`: "521…",
 * espacios y guiones), da un teléfono mexicano. Cuerpo con otra forma → 400 genérico; un texto que no es teléfono
 * (p.ej. 10 dígitos sin 52) → 400 `TELEFONO_INVALIDO`, con el formato que se espera.
 */
export function toCreditPhoneBody(input: CreditPhoneBodyInput): CreditPhoneBody {
  const parsed = creditPhoneBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  const waId = parseWaId({ cell: parsed.data.waId });
  if (!waId) throw new PortfolioError({ portfolioCode: "TELEFONO_INVALIDO" });
  return { waId };
}

/**
 * Dos nombres son de la misma persona si coinciden sin acentos, mayúsculas, signos ni espacios de sobra (WD 1A: una
 * renovación repite el teléfono con el mismo nombre).
 */
export function isSamePersonName(input: SamePersonNameInput): boolean {
  return normalizeText(input.first) === normalizeText(input.second);
}

/**
 * Decide el cambio (spec-41, WD 1A y H2): si otro crédito activo con el número es de otra persona → 409. Si un perfil
 * del piloto de otro crédito ya lo tiene: de otra persona, o de un crédito inactivo o que ya no existe → 409 (su
 * teléfono es único y no se puede mover encima); de la misma persona → se cambia el crédito pero su perfil no se
 * mueve. Sin perfil en el número, el perfil del crédito se mueve con él.
 */
export function decideCreditPhoneChange(input: CreditPhoneDecisionInput): CreditPhoneDecision {
  const { creditName, owner } = input;
  const otherPerson = input.otherCreditNames.some((name) => !isSamePersonName({ first: creditName, second: name }));
  if (otherPerson) return { kind: "IN_USE" };
  if (owner.kind === "NONE") return { kind: "CHANGE", moveProfile: true };
  if (owner.creditName === null || !isSamePersonName({ first: creditName, second: owner.creditName })) return { kind: "IN_USE" };
  return { kind: "CHANGE", moveProfile: false };
}

/**
 * Las filas del CSV con el teléfono corregido a mano de su crédito en lugar del que traen (WD 2A, spec-41 H1): así la
 * carga del catálogo no pisa el teléfono del crédito y la del piloto cae en el perfil que ya se movió (su llave es el
 * teléfono), sin crear uno duplicado con el número viejo. Las demás filas quedan igual.
 */
export function withEditedPhones<TRow extends CreditCsvLoadRow>(input: EditedPhonesRowsInput<TRow>): TRow[] {
  return input.rows.map((row) => {
    const waId = input.editedPhones.get(normalizeCreditNumber({ text: row.numeroCredito ?? "" }));
    return waId ? { ...row, numeroWhatsapp: waId, waId } : row;
  });
}
