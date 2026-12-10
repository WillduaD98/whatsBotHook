// Comprobantes de pago en el panel (spec-37: se ven y se revisan en la Cartera): textos de sus estados, las llamadas
// al servidor (la lista de un crédito o de "Sin crédito ligado", y la revisión) leídas con sus schemas de Zod (§17), y
// la línea de contexto del pago que toca al validar.
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { shortWeekDay } from './chatDates';
import { formatPesos } from './pilotoPanel';
import { paymentProofListSchema, paymentProofSchema } from '../schemas/paymentProof.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  DuePaymentContextInput,
  PaymentProofDto,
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
  regresado_por_cliente: 'Regresado por cliente'
};

/** Estados que el asesor puede poner ('regresado_por_cliente' solo lo pone el cliente). */
export const PAYMENT_PROOF_MANUAL_STATUSES: readonly PaymentProofStatus[] = ['pendiente', 'validado', 'rechazado'];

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
 * Línea de contexto del pago que toca (spec-18): "Pago del lun 7 dic · toca $1,200.00 · pendiente $600.00", o "Sin
 * crédito ligado; no se aplica a la cartera".
 */
export function duePaymentContext(input: DuePaymentContextInput): string {
  const due = input.proof.duePayment;
  if (!due) return 'Sin crédito ligado; no se aplica a la cartera';
  return `Pago del ${shortWeekDay({ day: due.dueDay })} · toca ${formatPesos({ monto: due.amountDue })} · pendiente ${formatPesos({ monto: due.pending })}`;
}
