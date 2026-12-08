// Comprobantes de pago en el panel: estados y sus textos, llamadas al servidor (listado y revisión) y validación en
// runtime de sus respuestas (§1, §17), sin `as`.
import { apiFetch } from './api';
import type { ApiOutcome, FieldKind } from '../types/api.types';
import type {
  DuePaymentDto,
  PaymentProofDto,
  PaymentProofListDto,
  PaymentProofListRequestInput,
  PaymentProofReviewRequestInput,
  PaymentProofStatus,
  PaymentProofStatusOption,
  ValidatedMontoPromptInput
} from '../types/paymentProof.types';
import { hasFieldTypes, hasListPageShape, isRecord, readApiResponse } from './apiResponse';
import { shortWeekDay } from './chatDates';
import { formatPesos } from './pilotoPanel';

/** Estados de un comprobante (los mismos que el servidor). */
export const PAYMENT_PROOF_STATUSES = ['pendiente', 'validado', 'rechazado', 'regresado_por_cliente'] as const;

/** Texto de cada estado en la tabla y en los botones. */
export const PAYMENT_PROOF_STATUS_LABELS: Readonly<Record<PaymentProofStatus, string>> = {
  pendiente: 'Pendiente',
  validado: 'Validado',
  rechazado: 'Rechazado',
  regresado_por_cliente: 'Regresado por cliente'
};

/** Opciones del selector de estado, en el orden en que se muestran. */
export const PAYMENT_PROOF_STATUS_OPTIONS: readonly PaymentProofStatusOption[] = [
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'validado', label: 'Validados' },
  { value: 'rechazado', label: 'Rechazados' },
  { value: 'regresado_por_cliente', label: 'Regresados por cliente' },
  { value: '', label: 'Todos' }
];

/** Estados que el asesor puede poner con los botones "Marcar …" ('regresado_por_cliente' solo lo pone el cliente). */
export const PAYMENT_PROOF_MANUAL_STATUSES: readonly PaymentProofStatus[] = ['pendiente', 'validado', 'rechazado'];

/** Mensaje si el listado falla o el servidor responde algo con forma inesperada. */
export const PAYMENT_PROOF_LIST_ERROR_MESSAGE = 'Error al cargar comprobantes';

/** Mensaje si la revisión falla o el servidor responde algo con forma inesperada. */
export const PAYMENT_PROOF_UPDATE_ERROR_MESSAGE = 'Error al actualizar el comprobante';

/** Campos de `PaymentProofDto` y su tipo (`status` y `duePayment` se revisan aparte). */
const PAYMENT_PROOF_DTO_FIELDS: Readonly<Record<Exclude<keyof PaymentProofDto, 'status' | 'duePayment'>, FieldKind>> = {
  id: 'string',
  waId: 'string',
  numeroCredito: 'nullableString',
  mediaUrl: 'string',
  mimeType: 'nullableString',
  createdAt: 'string',
  creditName: 'nullableString',
  creditNumber: 'nullableString'
};

/** El valor es uno de los estados del comprobante. */
export function isPaymentProofStatus(value: unknown): value is PaymentProofStatus {
  return PAYMENT_PROOF_STATUSES.some((status) => status === value);
}

/** Campos del pago que toca y su tipo. */
const DUE_PAYMENT_DTO_FIELDS: Readonly<Record<keyof DuePaymentDto, FieldKind>> = {
  dueDay: 'string',
  amountDue: 'number',
  pending: 'number'
};

/** El pago que toca del crédito ligado: `null` (sin crédito ligado) o sus tres campos con su tipo. */
function isDuePaymentOrNull(value: unknown): value is DuePaymentDto | null {
  return value === null || (isRecord(value) && hasFieldTypes({ value, fields: DUE_PAYMENT_DTO_FIELDS }));
}

/** Comprobante con todos sus campos y tipos, un estado conocido y su pago que toca (o `null`). */
export function isPaymentProofDto(value: unknown): value is PaymentProofDto {
  return (
    isRecord(value) &&
    hasFieldTypes({ value, fields: PAYMENT_PROOF_DTO_FIELDS }) &&
    isPaymentProofStatus(value.status) &&
    isDuePaymentOrNull(value.duePayment)
  );
}

/** Respuesta de `GET /api/payment-proofs` válida: página numérica y cada comprobante con la forma de `PaymentProofDto`. */
export function isPaymentProofListDto(value: unknown): value is PaymentProofListDto {
  return isRecord(value) && hasListPageShape({ value, isItem: isPaymentProofDto });
}

/** Pide la primera página de comprobantes, filtrada por estado (vacío = todos). */
export async function fetchPaymentProofs(input: PaymentProofListRequestInput): Promise<ApiOutcome<PaymentProofListDto>> {
  const params = input.status ? `?status=${encodeURIComponent(input.status)}` : '';
  const response = await apiFetch({ path: `/api/payment-proofs${params}`, token: input.authToken });
  return readApiResponse({ response, isValid: isPaymentProofListDto, invalidMessage: PAYMENT_PROOF_LIST_ERROR_MESSAGE });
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
  return readApiResponse({ response, isValid: isPaymentProofDto, invalidMessage: PAYMENT_PROOF_UPDATE_ERROR_MESSAGE });
}

/**
 * Línea de contexto del pago que toca (spec-18): "Pago del lun 7 dic · toca $1,200.00 · pendiente $600.00", o "Sin
 * crédito ligado; no se aplica a la cartera".
 */
export function duePaymentContext(input: ValidatedMontoPromptInput): string {
  const due = input.proof?.duePayment;
  if (!due) return 'Sin crédito ligado; no se aplica a la cartera';
  return `Pago del ${shortWeekDay({ day: due.dueDay })} · toca ${formatPesos({ monto: due.amountDue })} · pendiente ${formatPesos({ monto: due.pending })}`;
}

/**
 * Pide al asesor el monto con el que valida, con la línea de contexto del pago que toca arriba. `null` si cancela.
 * Conversión mínima: "1,500" o "$1500" dan NaN, que viaja como `null` y el servidor responde 400 con su mensaje.
 */
export function askValidatedMonto(input: ValidatedMontoPromptInput): number | null {
  const montoTexto = window.prompt(`${duePaymentContext(input)}\n\n¿Por cuánto monto fue validado?`);
  return montoTexto === null ? null : Number(montoTexto);
}
