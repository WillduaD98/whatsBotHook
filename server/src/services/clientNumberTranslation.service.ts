// Lectura de la traducción del número de cliente (spec-56 E1c): de los números que mandaron o teclearon los clientes,
// cuáles son su número de cliente y a qué crédito sin liquidar de su mismo teléfono se resuelven (la regla pura vive en
// clientNumberTranslation.mapper). La usan la verificación del bot y los comprobantes. También reconoce al cliente por
// su WhatsApp (spec-56 E2), con la misma lectura de "sin liquidar". Sin números en los logs (§22).
import { toClientNumberTranslations, toPhoneCreditOutcome, translatedCreditOf } from "../mappers/clientNumberTranslation.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import type {
  ClientNumberTranslations,
  ClientNumberTranslationsInput,
  PhoneCreditNumberLean,
  PhoneCreditOutcome,
  SettledCreditNumberLean,
  SettledCreditNumbersInput
} from "../types/clientNumber.types.js";
import type { CreditForPhoneInput, CreditLean } from "../types/credit.types.js";
import type { CreditNumber } from "../types/creditNumber.types.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { normalizeCreditNumber, waIdListVariants, waIdVariants } from "../utils/normalize.js";
import { findCreditForPhone } from "./credit.service.js";

/**
 * Lee de una vez las traducciones de varios números con su teléfono: los créditos de esos teléfonos que ya coinciden
 * por número de crédito y los activos con ese número de cliente (en paralelo), y luego cuáles de estos ya están
 * liquidados. Los números van en solo dígitos y los teléfonos en sus dos formas (52 y 521). Sin números, sin consultas.
 */
export async function readClientNumberTranslations(input: ClientNumberTranslationsInput): Promise<ClientNumberTranslations> {
  const numbers = [...new Set(input.typed.map((typed) => normalizeCreditNumber({ text: typed.number })))].filter(Boolean);
  if (numbers.length === 0) return new Map();
  const waId = { $in: waIdListVariants({ waIds: input.typed.map((typed) => typed.waId) }) };
  const [phoneCredits, candidates] = await Promise.all([
    Credit.find({ numeroCredito: { $in: numbers }, activo: true, waId }, { _id: 0, numeroCredito: 1, waId: 1 }).lean<PhoneCreditNumberLean[]>(),
    Credit.find({ numeroCliente: { $in: numbers }, activo: true, waId }).lean<CreditLean[]>()
  ]);
  if (candidates.length === 0) return new Map();
  const settledNumbers = await readSettledCreditNumbers({ numbers: candidates.map((credit) => credit.numeroCredito) });
  return toClientNumberTranslations({ phoneCredits, candidates, settledNumbers });
}

/**
 * Cuáles de esos créditos ya están liquidados (su cartera tiene `settledAt`), en UNA consulta: la lectura de la regla
 * de "sin liquidar" (`isUnsettledCredit`) que comparten la traducción (E1c), el reconocimiento por WhatsApp (E2) y la
 * protección 2 del CSV (spec-55 E3b).
 */
export async function readSettledCreditNumbers(input: SettledCreditNumbersInput): Promise<ReadonlySet<CreditNumber>> {
  const settled = await CreditPayment.find(
    { numeroCredito: { $in: [...input.numbers] }, settledAt: { $ne: null } },
    { _id: 0, numeroCredito: 1 }
  ).lean<SettledCreditNumberLean[]>();
  return new Set(settled.map((payment) => payment.numeroCredito));
}

/**
 * Reconoce al cliente por su WhatsApp (spec-56 E2): todos sus créditos, activos o no (52 y 521 cuentan igual; con eso se
 * sabe si está registrado), y cuáles de los activos ya están liquidados. Sin activos, sin la segunda consulta.
 */
export async function findUnsettledCreditForPhone(input: WaIdInput): Promise<PhoneCreditOutcome> {
  const credits = await Credit.find({ waId: { $in: waIdVariants({ waId: input.waId }) } }).lean<CreditLean[]>();
  const activeNumbers = credits.filter((credit) => credit.activo).map((credit) => credit.numeroCredito);
  const settledNumbers = activeNumbers.length > 0 ? await readSettledCreditNumbers({ numbers: activeNumbers }) : new Set<CreditNumber>();
  return toPhoneCreditOutcome({ credits, settledNumbers });
}

/**
 * El crédito activo de lo que tecleó el cliente en la verificación del bot, siempre de su mismo WhatsApp (spec-48):
 * primero como número de crédito; si no, como número de cliente → su único crédito sin liquidar. `null` si ninguno
 * (desconocido, de otro teléfono o ambiguo): el bot lo cuenta como intento fallido (spec-52).
 */
export async function findCreditForPhoneOrClient(input: CreditForPhoneInput): Promise<CreditLean | null> {
  const byCreditNumber = await findCreditForPhone(input);
  if (byCreditNumber) return byCreditNumber;
  const translations = await readClientNumberTranslations({ typed: [{ waId: input.waId, number: input.numeroCredito }] });
  return translatedCreditOf({ translations, waId: input.waId, number: input.numeroCredito });
}
