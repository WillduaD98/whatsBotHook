// Transformaciones puras de los comprobantes de pago (sin BD ni envío): lectura de lo que manda el panel (listado de un
// crédito o de "Sin crédito ligado", spec-37, revisión y descarte, spec-40; con Zod, §17), cuándo y qué se le avisa al
// cliente, sus mensajes y la salida al panel (lean → DTO).
import { INVALID_DATA_MESSAGE } from "../errors/DomainError.js";
import { CREDIT_NUMBER_LABEL } from "../shared/credit.constants.js";
import {
  PAYMENT_PROOF_REVIEW_STATUSES,
  PAYMENT_PROOF_STATUS,
  PROOF_REJECTED_ATTENTION_REASON,
  PROOF_REJECTED_BUTTON_PREFIX,
  PROOF_REJECTED_BUTTON_TITLE
} from "../shared/paymentProof.constants.js";
import {
  paymentProofDiscardBodySchema,
  paymentProofListQuerySchema,
  paymentProofMontoSchema,
  paymentProofReviewStatusSchema
} from "../schemas/paymentProof.schema.js";
import type { ListPage } from "../types/pagination.types.js";
import type {
  PaymentProofDiscardFields,
  PaymentProofDiscardRequestInput,
  PaymentProofDiscardRequestOutcome,
  PaymentProofDto,
  PaymentProofDtoInput,
  PaymentProofIdInput,
  PaymentProofListQueryInput,
  PaymentProofListRequestOutcome,
  PaymentProofNotifyDecisionInput,
  PaymentProofReviewChanges,
  PaymentProofReviewChangesInput,
  PaymentProofReviewRequestInput,
  PaymentProofReviewRequestOutcome,
  PaymentProofReviewResult,
  PaymentProofScope,
  PaymentProofScopeQueryInput,
  ProofLinkedCredit,
  ProofLinkedCreditInput,
  RejectedMessageInput,
  RejectedProofButtonReadInput,
  RejectedProofReasonInput,
  ValidatedMessageInput
} from "../types/paymentProof.types.js";
import type { MenuButton } from "../types/whatsapp.types.js";
import { formatShortWeekDay } from "../utils/fecha.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { readPageWindow } from "../utils/pagination.js";
import { isValidCreditNumber } from "./credit.mapper.js";
import { firstLinkedPayment } from "./creditPayment.mapper.js";

/** Mensaje (400) cuando el estado no es uno de los que acepta la revisión (sin `descartado`: mismo texto que antes). */
const INVALID_STATUS_MESSAGE = `status debe ser uno de: ${PAYMENT_PROOF_REVIEW_STATUSES.join(", ")}`;

/** Mensaje (400) cuando se valida sin un monto válido. */
const INVALID_MONTO_MESSAGE = "monto es obligatorio al validar y debe ser un número mayor que 0";

/** Mensaje (400) cuando la consulta de la lista no pide exactamente un crédito válido o "Sin crédito ligado". */
const INVALID_LIST_QUERY_MESSAGE = `Pide los comprobantes de un ${CREDIT_NUMBER_LABEL} válido o unlinked=true (solo uno)`;

/** Qué pidió la consulta ya revisada: un crédito (solo dígitos, de 4 a 10) o "Sin crédito ligado"; `null` si no sirve. */
function toProofScope(input: PaymentProofScopeQueryInput): PaymentProofScope | null {
  if (input.numeroCredito === undefined) return { kind: "unlinked" };
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito });
  return isValidCreditNumber({ numeroCredito }) ? { kind: "credit", numeroCredito } : null;
}

/**
 * Consulta de la lista (spec-37, Zod): exactamente uno de `numeroCredito` o `unlinked=true`, y la página. Cualquier
 * otro campo (como el viejo `status`), ninguno de los dos, los dos o un número inválido → 400.
 */
export function toPaymentProofListInput(input: PaymentProofListQueryInput): PaymentProofListRequestOutcome {
  const parsed = paymentProofListQuerySchema.safeParse(input.query);
  const scope = parsed.success ? toProofScope(parsed.data) : null;
  if (!parsed.success || !scope) return { ok: false, message: INVALID_LIST_QUERY_MESSAGE };
  const { page, pageSize } = parsed.data;
  return { ok: true, input: { ...readPageWindow({ page, pageSize }), scope } };
}

/**
 * Revisión del asesor (Zod): solo `status` y `monto` del body (whitelist, §23). Al validar, el monto es obligatorio;
 * con otro estado el monto que venga se ignora.
 */
export function toPaymentProofReviewInput(input: PaymentProofReviewRequestInput): PaymentProofReviewRequestOutcome {
  const id = String(input.id ?? "");
  const status = paymentProofReviewStatusSchema.safeParse(input.body.status);
  if (!status.success) return { ok: false, message: INVALID_STATUS_MESSAGE };
  if (status.data !== PAYMENT_PROOF_STATUS.VALIDADO) return { ok: true, input: { id, status: status.data } };

  const monto = paymentProofMontoSchema.safeParse(input.body.monto);
  if (!monto.success) return { ok: false, message: INVALID_MONTO_MESSAGE };
  return { ok: true, input: { id, status: status.data, monto: monto.data } };
}

/**
 * Descarte del asesor (spec-40, Zod): el body debe venir vacío (cualquier campo → 400 con el texto de datos
 * inválidos); quién descarta sale del token, nunca del body.
 */
export function toPaymentProofDiscardInput(input: PaymentProofDiscardRequestInput): PaymentProofDiscardRequestOutcome {
  if (!paymentProofDiscardBodySchema.safeParse(input.body).success) return { ok: false, message: INVALID_DATA_MESSAGE };
  return { ok: true, input: { id: String(input.id ?? "") } };
}

/**
 * Qué se le avisa al cliente: solo si el asesor cambió el estado (validar dos veces no manda un segundo mensaje) y
 * solo al validar o rechazar. `null` = no se avisa.
 */
export function toReviewResult(input: PaymentProofNotifyDecisionInput): PaymentProofReviewResult | null {
  const { review, previousStatus } = input;
  if (review.status === previousStatus) return null;
  if (review.status === PAYMENT_PROOF_STATUS.VALIDADO) return { status: review.status, monto: review.monto };
  return review.status === PAYMENT_PROOF_STATUS.RECHAZADO ? { status: review.status } : null;
}

/** Aviso de comprobante validado, con el monto en formato de México (1500 → "$1,500"). */
export function buildValidatedMessage(input: ValidatedMessageInput): string {
  return `✅ Tu comprobante de pago fue validado por $${input.monto.toLocaleString("es-MX")}. ¡Gracias!`;
}

/**
 * Aviso de comprobante rechazado (texto aprobado por WD, spec-19), que va con el botón de atención personalizada.
 * Variantes: sin pago ligado no lleva fecha; sin teléfono configurado no lleva número.
 */
export function buildRejectedMessage(input: RejectedMessageInput): string {
  const { paymentDay } = input;
  const opening = paymentDay
    ? `❌ Tu comprobante del pago del ${formatShortWeekDay({ day: paymentDay })} no pudo validarse.`
    : "❌ Tu comprobante de pago no pudo validarse.";
  const tel = input.contactTel.trim();
  const call = tel ? `Por favor llámanos hoy al ${tel}` : "Por favor llámanos hoy";
  return `${opening}\n${call}, o toca el botón para recibir atención personalizada por aquí.`;
}

/** Botón del aviso de rechazo: su id lleva el del comprobante (`PROOF_REJECTED:<proofId>`, spec-19). */
export function rejectedProofButton(input: PaymentProofIdInput): MenuButton {
  return { id: `${PROOF_REJECTED_BUTTON_PREFIX}${input.proofId}`, title: PROOF_REJECTED_BUTTON_TITLE };
}

/** El comprobante del botón del rechazo que tocó el cliente, o `null` si no tocó ese botón. */
export function readRejectedProofButton(input: RejectedProofButtonReadInput): string | null {
  const id = input.interactiveBtnId;
  return id?.startsWith(PROOF_REJECTED_BUTTON_PREFIX) ? id.slice(PROOF_REJECTED_BUTTON_PREFIX.length) : null;
}

/** Motivo de la atención pedida con ese botón: "Comprobante rechazado del pago del lun 7 dic", o sin fecha. */
export function rejectedProofReason(input: RejectedProofReasonInput): string {
  const { paymentDay } = input;
  if (!paymentDay) return PROOF_REJECTED_ATTENTION_REASON;
  return `${PROOF_REJECTED_ATTENTION_REASON} del pago del ${formatShortWeekDay({ day: paymentDay })}`;
}

/**
 * Lo que se guarda al revisar: el monto solo al validar y el día del pago solo al rechazar. En otro estado el día
 * guardado no se usa (el botón solo lee comprobantes rechazados), así que no se limpia.
 */
export function toReviewChanges(input: PaymentProofReviewChangesInput): PaymentProofReviewChanges {
  const { review } = input;
  if (review.status === PAYMENT_PROOF_STATUS.VALIDADO) return { status: review.status, monto: review.monto };
  if (review.status === PAYMENT_PROOF_STATUS.RECHAZADO) return { status: review.status, rejectedPaymentDay: input.rejectedPaymentDay };
  return { status: review.status };
}

/** Quién y cuándo (ISO) descartó el comprobante (spec-40); `null` los dos si no se ha descartado. */
function toDiscardFields(input: PaymentProofDtoInput): PaymentProofDiscardFields {
  const { proof } = input;
  return { discardedBy: proof.discardedBy ?? null, discardedAt: proof.discardedAt?.toISOString() ?? null };
}

/**
 * Comprobante para el panel: `_id` → `id`, fechas ISO, los campos de la lista (con el monto validado, spec-37, y quién
 * y cuándo lo descartó, spec-40) y el crédito de su teléfono.
 */
export function toPaymentProofDto(input: PaymentProofDtoInput): PaymentProofDto {
  const { proof, creditContact } = input;
  return {
    id: proof._id.toString(),
    waId: proof.waId,
    numeroCredito: proof.numeroCredito ?? null,
    mediaUrl: proof.mediaUrl,
    mimeType: proof.mimeType ?? null,
    status: proof.status,
    monto: proof.monto ?? null,
    createdAt: proof.createdAt.toISOString(),
    ...toDiscardFields(input),
    creditName: creditContact?.creditName ?? null,
    creditNumber: creditContact?.creditNumber ?? null,
    duePayment: input.duePayment,
    linkedCredit: input.linkedCredit
  };
}

/**
 * El crédito al que quedó ligado un comprobante (spec-56 E1c): el primero de sus créditos ligados que tiene cartera (la
 * misma regla que la Cartera, spec-37, con `firstLinkedPayment`), con su número de cliente; `null` si ninguno tiene.
 */
export function toProofLinkedCredit(input: ProofLinkedCreditInput): ProofLinkedCredit | null {
  const payments = [...input.withPayment.keys()].map((numeroCredito) => ({ numeroCredito }));
  const linked = firstLinkedPayment({ numbers: input.numbers, payments });
  if (!linked) return null;
  return { creditNumber: linked.numeroCredito, clientNumber: input.clientNumbers.get(linked.numeroCredito) ?? null };
}

/** Página de comprobantes para el panel, con cada uno ya como DTO. */
export function toPaymentProofListDto(input: ListPage<PaymentProofDtoInput>): ListPage<PaymentProofDto> {
  return { ...input, items: input.items.map((item) => toPaymentProofDto(item)) };
}
