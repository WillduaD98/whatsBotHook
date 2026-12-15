// Comprobantes de pago en el panel (spec-37: se ven y se revisan en la Cartera): textos de sus estados, las llamadas
// al servidor (la lista de un crédito o de "Sin crédito ligado", la revisión y el descarte, spec-40) leídas con sus
// schemas de Zod (§17), la línea de contexto del pago que toca al validar y la de un descartado.
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { shortDateTime, shortWeekDay } from './chatDates';
import { clientNumberLabel, creditNumberLabel } from './contactName';
import { formatPesos } from './pilotoPanel';
import { paymentProofListSchema, paymentProofSchema } from '../schemas/paymentProof.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  DuePaymentContextInput,
  PaymentProofDiscardRequestInput,
  PaymentProofDto,
  PaymentProofInput,
  PaymentProofListDto,
  PaymentProofListRequestInput,
  PaymentProofReviewRequestInput,
  PaymentProofScope,
  PaymentProofStatus
} from '../types/paymentProof.types';

/** Texto de cada estado en la lista y en los botones. */
export const PAYMENT_PROOF_STATUS_LABELS: Readonly<Record<PaymentProofStatus, string>> = {
  pendiente: 'Pendiente',
  validado: 'Validado',
  rechazado: 'Rechazado',
  regresado_por_cliente: 'Regresado por cliente',
  descartado: 'Descartado'
};

/**
 * Estados que el asesor puede poner con "Marcar …" ('regresado_por_cliente' solo lo pone el cliente; 'descartado' tiene
 * su botón con doble confirmación, spec-40).
 */
export const PAYMENT_PROOF_MANUAL_STATUSES: readonly PaymentProofStatus[] = ['pendiente', 'validado', 'rechazado'];

/** Pregunta de la doble confirmación de "Descartar" (texto aprobado por WD, spec-40). */
export const PAYMENT_PROOF_DISCARD_QUESTION =
  '¿Descartar este comprobante? El cliente no recibirá ningún mensaje y no se aplicará ningún pago.';

/** Mensaje si el descarte falla sin texto del servidor. */
export const PAYMENT_PROOF_DISCARD_ERROR_MESSAGE = 'No se pudo descartar el comprobante';

/** Mensaje si la lista falla o el servidor responde algo con forma inesperada. */
export const PAYMENT_PROOF_LIST_ERROR_MESSAGE = 'Error al cargar comprobantes';

/** Mensaje si la revisión falla o el servidor responde algo con forma inesperada. */
export const PAYMENT_PROOF_UPDATE_ERROR_MESSAGE = 'Error al actualizar el comprobante';

/** El query string de un alcance: el crédito de la Cartera, o "Sin crédito ligado". */
function scopeParams(input: PaymentProofScope): Record<string, string> {
  return input.kind === 'credit' ? { numeroCredito: input.numeroCredito } : { unlinked: 'true' };
}

/** Pide una página de comprobantes de un crédito o de "Sin crédito ligado" (primero los por revisar). */
export async function fetchPaymentProofs(input: PaymentProofListRequestInput): Promise<ApiOutcome<PaymentProofListDto>> {
  const params = new URLSearchParams({ ...scopeParams(input.scope), page: String(input.page) });
  const response = await apiFetch({ path: `/api/payment-proofs?${params.toString()}`, token: input.authToken });
  return readSchemaResponse({ response, schema: paymentProofListSchema, invalidMessage: PAYMENT_PROOF_LIST_ERROR_MESSAGE });
}

/** Guarda la revisión del asesor; el monto solo va al validar (`undefined` se omite del body). */
export async function reviewPaymentProof(input: PaymentProofReviewRequestInput): Promise<ApiOutcome<PaymentProofDto>> {
  const response = await apiFetch({
    path: `/api/payment-proofs/${encodeURIComponent(input.id)}`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: input.status, monto: input.monto }),
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: paymentProofSchema, invalidMessage: PAYMENT_PROOF_UPDATE_ERROR_MESSAGE });
}

/**
 * Descarta un comprobante pendiente (spec-40): sin body; quién lo descarta sale de la sesión. El 409 (ya no estaba
 * pendiente) llega con el texto del servidor.
 */
export async function discardPaymentProof(input: PaymentProofDiscardRequestInput): Promise<ApiOutcome<PaymentProofDto>> {
  const response = await apiFetch({
    path: `/api/payment-proofs/${encodeURIComponent(input.id)}/discard`,
    method: 'POST',
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: paymentProofSchema, invalidMessage: PAYMENT_PROOF_DISCARD_ERROR_MESSAGE });
}

/** Línea de un descartado (texto aprobado por WD, spec-40): "Descartado · {quién} · {fecha}". */
export function discardedLine(input: PaymentProofInput): string {
  const { proof } = input;
  const when = proof.discardedAt ? shortDateTime({ date: proof.discardedAt }) : '—';
  return `Descartado · ${proof.discardedBy ?? '—'} · ${when}`;
}

/**
 * El crédito junto al dueño (spec-56 E1c, aprobado por WD 2026-12-15). Si quedó ligado: "NumeroCliente NNNN" si ese
 * crédito tiene número de cliente; si no, "NumeroCredito NNNN". Si no quedó ligado: "NumeroCredito NNNN" con lo que
 * tecleó el cliente; `null` si no tecleó nada (no se muestra).
 */
export function proofLinkedCreditLabel(input: PaymentProofInput): string | null {
  const { linkedCredit, numeroCredito } = input.proof;
  if (linkedCredit) {
    return clientNumberLabel({ clientNumber: linkedCredit.clientNumber }) ?? creditNumberLabel({ creditNumber: linkedCredit.creditNumber });
  }
  return numeroCredito ? creditNumberLabel({ creditNumber: numeroCredito }) : null;
}

/**
 * Línea de contexto del pago que toca (spec-18): "Pago del lun 7 dic · toca $1,200.00 · pendiente $600.00", o "Sin
 * crédito ligado; no se aplica a la cartera".
 */
export function duePaymentContext(input: DuePaymentContextInput): string {
  const due = input.proof.duePayment;
  if (!due) return 'Sin crédito ligado; no se aplica a la cartera';
  return `Pago del ${shortWeekDay({ day: due.dueDay })} · toca ${formatPesos({ monto: due.amountDue })} · pendiente ${formatPesos({ monto: due.pending })}`;
}
