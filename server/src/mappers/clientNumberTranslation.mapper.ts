// Regla pura de la traducción del número de cliente (spec-56 E1c, borde 8): un número que manda o teclea el cliente y
// que es su número de cliente se resuelve a su crédito sin liquidar, siempre del mismo teléfono (spec-48). Si coincide
// un número de crédito de ese teléfono, gana; sin crédito sin liquidar, o con más de uno, no se traduce (se trata como
// un número desconocido). También reconocer al cliente por su WhatsApp (spec-56 E2), con la misma regla de "sin
// liquidar". Sin BD: lo lee clientNumberTranslation.service.
import type {
  ClientNumberTranslations,
  ClientNumberTranslationsBuildInput,
  PhoneClientNumberTranslations,
  PhoneCreditOutcome,
  PhoneCreditPickInput,
  PhoneTranslationsInput,
  TranslatedCreditInput,
  TypedCreditNumber,
  UnsettledCreditInput
} from "../types/clientNumber.types.js";
import type { CreditLean } from "../types/credit.types.js";
import type { ClientNumber, CreditNumber } from "../types/creditNumber.types.js";
import type { ProofNumberTranslations } from "../types/creditPayment.types.js";
import type { ProofLinksInput } from "../types/proofLink.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { normalizeCreditNumber, normalizeTo } from "../utils/normalize.js";

/** Sin traducciones: para quien a propósito no traduce (el mapa de `linkedCreditNumbers` es obligatorio). */
export const NO_PHONE_TRANSLATIONS: ProofNumberTranslations = new Map();

/**
 * La regla única de "sin liquidar" (spec-56 E1c y E2): su cartera no tiene `settledAt`. Un crédito sin cartera no está
 * en `settledNumbers`, así que cuenta como sin liquidar.
 */
export function isUnsettledCredit(input: UnsettledCreditInput): boolean {
  return !input.settledNumbers.has(input.credit.numeroCredito);
}

/**
 * Reconocer por WhatsApp (spec-56 E2): sin ningún crédito con ese teléfono → `notRegistered`; de sus créditos ACTIVOS,
 * su único sin liquidar → `found`; ninguno (solo liquidados o dados de baja) → `allSettled`; más de uno → `ambiguous`.
 */
export function toPhoneCreditOutcome(input: PhoneCreditPickInput): PhoneCreditOutcome {
  if (input.credits.length === 0) return { kind: "notRegistered" };
  const unsettled = input.credits.filter(
    (credit) => credit.activo && isUnsettledCredit({ credit, settledNumbers: input.settledNumbers })
  );
  const [credit] = unsettled;
  if (!credit) return { kind: "allSettled" };
  return unsettled.length === 1 ? { kind: "found", credit } : { kind: "ambiguous" };
}

/** Los números de crédito de cada teléfono (normalizado) que ya coinciden con lo tecleado: esos no se traducen. */
function ownCreditNumbersByPhone(input: ClientNumberTranslationsBuildInput): Map<WaId, Set<CreditNumber>> {
  const byPhone = new Map<WaId, Set<CreditNumber>>();
  for (const credit of input.phoneCredits) {
    if (!credit.waId) continue;
    const waId = normalizeTo({ waId: credit.waId });
    byPhone.set(waId, (byPhone.get(waId) ?? new Set()).add(credit.numeroCredito));
  }
  return byPhone;
}

/**
 * Los créditos sin liquidar de cada teléfono, agrupados por su número de cliente. "Sin liquidar" = su cartera no tiene
 * `settledAt` (un crédito sin cartera cuenta como sin liquidar). Se saltan los números de cliente que en ese teléfono
 * ya son un número de crédito.
 */
function unsettledByPhone(input: ClientNumberTranslationsBuildInput): Map<WaId, Map<ClientNumber, CreditLean[]>> {
  const own = ownCreditNumbersByPhone(input);
  const byPhone = new Map<WaId, Map<ClientNumber, CreditLean[]>>();
  for (const credit of input.candidates) {
    if (!credit.waId || !credit.numeroCliente || !isUnsettledCredit({ credit, settledNumbers: input.settledNumbers })) continue;
    const waId = normalizeTo({ waId: credit.waId });
    if (own.get(waId)?.has(credit.numeroCliente)) continue;
    const byClient = byPhone.get(waId) ?? new Map<ClientNumber, CreditLean[]>();
    byClient.set(credit.numeroCliente, [...(byClient.get(credit.numeroCliente) ?? []), credit]);
    byPhone.set(waId, byClient);
  }
  return byPhone;
}

/**
 * Las traducciones de cada teléfono: solo los números de cliente con exactamente un crédito sin liquidar. Con dos o
 * más no se traduce: no se adivina a cuál iba.
 */
export function toClientNumberTranslations(input: ClientNumberTranslationsBuildInput): ClientNumberTranslations {
  const translations = new Map<WaId, PhoneClientNumberTranslations>();
  for (const [waId, byClient] of unsettledByPhone(input)) {
    const unique = [...byClient].flatMap(([clientNumber, credits]) => (credits.length === 1 ? [[clientNumber, credits[0]] as const] : []));
    translations.set(waId, new Map(unique));
  }
  return translations;
}

/** Los números que mandaron los clientes en sus comprobantes, cada uno con su teléfono (los que no mandaron, no van). */
export function typedProofNumbers(input: ProofLinksInput): TypedCreditNumber[] {
  return input.proofs.flatMap((proof) => (proof.numeroCredito ? [{ waId: proof.waId, number: proof.numeroCredito }] : []));
}

/** Las traducciones de un teléfono (en su forma 52 o 521), con el crédito completo; ninguna si no tiene. */
function phoneTranslationsOf(input: PhoneTranslationsInput): PhoneClientNumberTranslations {
  return input.translations.get(normalizeTo({ waId: input.waId })) ?? new Map();
}

/**
 * Las traducciones de un teléfono para ligar comprobantes (`linkedCreditNumbers`): de cada número de cliente, solo el
 * número de crédito al que se traduce.
 */
export function proofTranslationsOf(input: PhoneTranslationsInput): ProofNumberTranslations {
  const byClient = phoneTranslationsOf(input);
  return new Map([...byClient].map(([clientNumber, credit]) => [clientNumber, credit.numeroCredito] as const));
}

/** El crédito sin liquidar al que se traduce lo que tecleó ese teléfono, o `null` si no se traduce. */
export function translatedCreditOf(input: TranslatedCreditInput): CreditLean | null {
  const number = normalizeCreditNumber({ text: input.number });
  return phoneTranslationsOf(input).get(number) ?? null;
}
