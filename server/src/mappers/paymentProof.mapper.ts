// Transformaciones puras de los comprobantes de pago (sin BD ni envío): lectura de lo que manda el panel (listado y
// revisión), cuándo y qué se le avisa al cliente, sus mensajes y la salida al panel (lean → DTO).
import { PAYMENT_PROOF_STATUS, PAYMENT_PROOF_STATUSES } from "../shared/paymentProof.constants.js";
import type { ClienteContactInput } from "../types/cliente.types.js";
import type { ListPage } from "../types/pagination.types.js";
import type {
  PaymentProofDto,
  PaymentProofDtoInput,
  PaymentProofListQueryInput,
  PaymentProofListRequestOutcome,
  PaymentProofNotifyDecisionInput,
  PaymentProofReviewRequestInput,
  PaymentProofReviewRequestOutcome,
  PaymentProofReviewResult,
  PaymentProofStatus,
  ValidatedMessageInput
} from "../types/paymentProof.types.js";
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

/** Aviso de comprobante rechazado; sin teléfono configurado se pide comunicarse "con nosotros". */
export function buildRejectedMessage(input: ClienteContactInput): string {
  const tel = input.contactTel.trim();
  const contact = tel ? `al ${tel}` : "con nosotros";
  return `❌ Tu comprobante de pago fue rechazado. Por favor comunícate ${contact} para más información.`;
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
    creditNumber: creditContact?.creditNumber ?? null
  };
}

/** Página de comprobantes para el panel, con cada uno ya como DTO. */
export function toPaymentProofListDto(input: ListPage<PaymentProofDtoInput>): ListPage<PaymentProofDto> {
  return { ...input, items: input.items.map((item) => toPaymentProofDto(item)) };
}
