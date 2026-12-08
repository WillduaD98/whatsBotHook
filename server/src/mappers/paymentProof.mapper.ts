// Transformaciones puras de los comprobantes de pago (sin BD ni envío): lectura de lo que manda el panel (listado y
// revisión), cuándo y qué se le avisa al cliente, sus mensajes y la salida al panel (lean → DTO).
import {
  PAYMENT_PROOF_STATUS,
  PAYMENT_PROOF_STATUSES,
  PROOF_REJECTED_ATTENTION_REASON,
  PROOF_REJECTED_BUTTON_PREFIX,
  PROOF_REJECTED_BUTTON_TITLE
} from "../shared/paymentProof.constants.js";
import type { ListPage } from "../types/pagination.types.js";
import type {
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
  PaymentProofStatus,
  RejectedMessageInput,
  RejectedProofButtonReadInput,
  RejectedProofReasonInput,
  ValidatedMessageInput
} from "../types/paymentProof.types.js";
import type { MenuButton } from "../types/whatsapp.types.js";
import { formatShortWeekDay } from "../utils/fecha.js";
import { readPageWindow } from "../utils/pagination.js";

/** Mensaje (400) cuando el estado no es uno de los del comprobante. */
const INVALID_STATUS_MESSAGE = `status debe ser uno de: ${PAYMENT_PROOF_STATUSES.join(", ")}`;

/** Mensaje (400) cuando se valida sin un monto válido. */
const INVALID_MONTO_MESSAGE = "monto es obligatorio al validar y debe ser un número mayor que 0";

/** El valor es uno de los estados del comprobante. */
function isPaymentProofStatus(value: unknown): value is PaymentProofStatus {
  return PAYMENT_PROOF_STATUSES.some((status) => status === value);
}

/** Número real mayor que 0. Rechaza texto (aunque sea "1500"), NaN, Infinity, 0 y negativos. */
function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Paginación y filtro por estado del listado; un estado que no existe es 400 (vacío = todos). */
export function toPaymentProofListInput(input: PaymentProofListQueryInput): PaymentProofListRequestOutcome {
  const statusRaw = String(input.status ?? "").trim();
  if (statusRaw && !isPaymentProofStatus(statusRaw)) return { ok: false, message: INVALID_STATUS_MESSAGE };
  const status = isPaymentProofStatus(statusRaw) ? statusRaw : null;
  return { ok: true, input: { ...readPageWindow(input), status } };
}

/**
 * Revisión del asesor: solo `status` y `monto` del body (whitelist, §23). Al validar, el monto es obligatorio; con
 * otro estado el monto que venga se ignora.
 */
export function toPaymentProofReviewInput(input: PaymentProofReviewRequestInput): PaymentProofReviewRequestOutcome {
  const id = String(input.id ?? "");
  const status = String(input.body.status ?? "").trim();
  if (!isPaymentProofStatus(status)) return { ok: false, message: INVALID_STATUS_MESSAGE };
  if (status !== PAYMENT_PROOF_STATUS.VALIDADO) return { ok: true, input: { id, status } };

  const { monto } = input.body;
  if (!isPositiveNumber(monto)) return { ok: false, message: INVALID_MONTO_MESSAGE };
  return { ok: true, input: { id, status, monto } };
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

/** Comprobante para el panel: `_id` → `id`, fecha ISO, solo los campos de la tabla y el crédito de su teléfono. */
export function toPaymentProofDto(input: PaymentProofDtoInput): PaymentProofDto {
  const { proof, creditContact } = input;
  return {
    id: proof._id.toString(),
    waId: proof.waId,
    numeroCredito: proof.numeroCredito ?? null,
    mediaUrl: proof.mediaUrl,
    mimeType: proof.mimeType ?? null,
    status: proof.status,
    createdAt: proof.createdAt.toISOString(),
    creditName: creditContact?.creditName ?? null,
    creditNumber: creditContact?.creditNumber ?? null,
    duePayment: input.duePayment
  };
}

/** Página de comprobantes para el panel, con cada uno ya como DTO. */
export function toPaymentProofListDto(input: ListPage<PaymentProofDtoInput>): ListPage<PaymentProofDto> {
  return { ...input, items: input.items.map((item) => toPaymentProofDto(item)) };
}
