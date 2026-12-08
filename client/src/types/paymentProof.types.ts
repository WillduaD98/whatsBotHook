// Types del panel de comprobantes de pago: lo que responde el servidor, el estado de la lista y de la revisión, y las
// props de las piezas del panel. Solo types (§25); los valores viven en lib/paymentProof.ts.
import type { PAYMENT_PROOF_STATUSES } from '../lib/paymentProof';
import type { AdminPanelProps, ApiAccessInput, ListPage } from './api.types';

/** Uno de los estados de un comprobante. */
export type PaymentProofStatus = (typeof PAYMENT_PROOF_STATUSES)[number];

/** Filtro del listado: un estado o `''` (todos). */
export type PaymentProofStatusFilter = PaymentProofStatus | '';

/** Opción del selector de estado. */
export type PaymentProofStatusOption = {
  value: PaymentProofStatusFilter;
  label: string;
};

/** Comprobante tal como lo manda el servidor: lo que muestra la tabla más su `id`. */
export type PaymentProofDto = {
  id: string;
  waId: string;
  numeroCredito: string | null;
  mediaUrl: string;
  mimeType: string | null;
  status: PaymentProofStatus;
  /** Fecha de recepción en ISO (se usa en el nombre de descarga). */
  createdAt: string;
  /** Nombre del titular según el CSV de créditos (spec-16); `null` si su teléfono no está ligado a un crédito. */
  creditName: string | null;
  /** Número del crédito ligado a su teléfono; se muestra si el cliente no mandó `numeroCredito`. */
  creditNumber: string | null;
  /** El pago que toca del crédito ligado (spec-18), para la línea de contexto al validar; `null` si no hay. */
  duePayment: DuePaymentDto | null;
};

/** El pago que toca de un crédito: el día (`YYYY-MM-DD`), cuánto toca y cuánto falta. */
export type DuePaymentDto = {
  dueDay: string;
  amountDue: number;
  pending: number;
};

/** Entrada de la pregunta del monto al validar: el comprobante (por su pago que toca). */
export type ValidatedMontoPromptInput = {
  proof: PaymentProofDto | undefined;
};

/** Respuesta de `GET /api/payment-proofs`. */
export type PaymentProofListDto = ListPage<PaymentProofDto>;

/** Entrada de `fetchPaymentProofs`: el filtro de estado y el token de la sesión. */
export type PaymentProofListRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  status: PaymentProofStatusFilter;
};

/** Cambio de estado que pide el asesor desde un botón "Marcar …". */
export type PaymentProofStatusChangeInput = {
  id: string;
  status: PaymentProofStatus;
};

/** Entrada de `reviewPaymentProof`: el cambio, el monto (solo al validar) y el token de la sesión. */
export type PaymentProofReviewRequestInput = PaymentProofStatusChangeInput &
  Pick<AdminPanelProps, 'authToken'> & {
    monto: number | undefined;
  };

/** Estado y acciones de la lista de comprobantes. */
export type PaymentProofList = {
  statusFilter: PaymentProofStatusFilter;
  setStatusFilter: (status: PaymentProofStatusFilter) => void;
  loading: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  items: PaymentProofDto[];
  total: number;
  reload: () => Promise<void>;
};

/** Estado y acción de la revisión: qué comprobante se está actualizando y cómo cambiar su estado. */
export type PaymentProofReview = {
  updatingId: string | null;
  changeStatus: (input: PaymentProofStatusChangeInput) => Promise<void>;
};

/** Entrada de `usePaymentProofReview`: la sesión y la lista, para mostrar errores y recargar tras el cambio. */
export type UsePaymentProofReviewInput = ApiAccessInput & {
  list: Pick<PaymentProofList, 'setError' | 'reload' | 'items'>;
};

/** Props del selector de estado. */
export type PaymentProofStatusSelectProps = {
  list: PaymentProofList;
};

/** Props de la tabla de comprobantes. */
export type PaymentProofsTableProps = ApiAccessInput & {
  items: PaymentProofDto[];
  review: PaymentProofReview;
};

/** Props de una fila de la tabla. */
export type PaymentProofRowProps = ApiAccessInput & {
  proof: PaymentProofDto;
  review: PaymentProofReview;
};

/** Props de la miniatura o enlace del comprobante. */
export type PaymentProofMediaProps = ApiAccessInput & {
  proof: PaymentProofDto;
};
