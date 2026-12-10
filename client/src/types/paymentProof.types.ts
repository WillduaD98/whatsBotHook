// Types de los comprobantes de pago en el panel (spec-37: se ven y se revisan en la Cartera, por cliente o en "Sin
// crédito ligado"): lo que responde el servidor (de sus schemas de Zod), las llamadas, el estado de la lista y de la
// revisión, y las props de las piezas. Solo types (§25); los valores viven en lib/paymentProof.ts.
import type { z } from 'zod';
import type { paymentProofListSchema, paymentProofSchema, paymentProofStatusSchema } from '../schemas/paymentProof.schema';
import type { ApiAccessInput } from './api.types';

/** Uno de los estados de un comprobante. */
export type PaymentProofStatus = z.output<typeof paymentProofStatusSchema>;

/** Comprobante tal como lo manda el servidor. */
export type PaymentProofDto = z.output<typeof paymentProofSchema>;

/** Respuesta de `GET /api/payment-proofs`. */
export type PaymentProofListDto = z.output<typeof paymentProofListSchema>;

/** Qué comprobantes se piden: los de un crédito de la Cartera, o los de "Sin crédito ligado". */
export type PaymentProofScope = { kind: 'credit'; numeroCredito: string } | { kind: 'unlinked' };

/** Entrada de `fetchPaymentProofs`: la sesión, qué comprobantes y qué página. */
export type PaymentProofListRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  scope: PaymentProofScope;
  page: number;
};

/** Entrada de lo que se calcula o se hace con un comprobante (su línea de descarte, pedir descartarlo). */
export type PaymentProofInput = {
  proof: PaymentProofDto;
};

/** Entrada de `duePaymentContext`: el comprobante (por su pago que toca). */
export type DuePaymentContextInput = PaymentProofInput;

/** Entrada de `discardPaymentProof` (spec-40): la sesión y qué comprobante. */
export type PaymentProofDiscardRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  id: string;
};

/**
 * Estado del descarte (spec-40): cuál espera la doble confirmación (`null` si ninguno), si se está mandando, el texto
 * del error del servidor, pedir descartar uno, confirmarlo y cancelar.
 */
export type PaymentProofDiscard = {
  discarding: PaymentProofDto | null;
  saving: boolean;
  error: string | null;
  askDiscard: (input: PaymentProofInput) => void;
  confirmDiscard: () => Promise<void>;
  cancelDiscard: () => void;
};

/** Props de la doble confirmación de "Descartar": el estado del descarte. */
export type PaymentProofDiscardConfirmProps = {
  discard: PaymentProofDiscard;
};

/** Props de los botones de un comprobante: el comprobante, la revisión y el descarte. */
export type PaymentProofActionsProps = PaymentProofInput & {
  review: PaymentProofReview;
  discard: PaymentProofDiscard;
};

/** Cambio de estado que pide el asesor para un comprobante. */
export type PaymentProofStatusChangeInput = {
  proof: PaymentProofDto;
  status: PaymentProofStatus;
};

/** Lo que se manda al revisar uno: el cambio y el monto (solo al validar; `undefined` en los demás). */
export type PaymentProofSendInput = PaymentProofStatusChangeInput & {
  monto: number | undefined;
};

/** Entrada de `reviewPaymentProof`: la sesión, qué comprobante, su nuevo estado y el monto (solo al validar). */
export type PaymentProofReviewRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  id: string;
  status: PaymentProofStatus;
  monto: number | undefined;
};

/** Entrada de `usePaymentProofList`: la sesión y qué comprobantes se piden (`null` mientras la ventana está cerrada). */
export type PaymentProofListHookInput = ApiAccessInput & {
  scope: PaymentProofScope | null;
};

/** Entrada de la carga de una página de la lista (1 = empezar de nuevo). */
export type PaymentProofPageLoadInput = {
  page: number;
};

/** Estado de la lista: los comprobantes cargados, cuántos hay, si carga, su error, cargar más y volver a pedirla. */
export type PaymentProofList = {
  items: PaymentProofDto[];
  total: number;
  loading: boolean;
  error: string | null;
  loadMore: () => Promise<void>;
  reload: () => Promise<void>;
};

/** Entrada de `usePaymentProofReview`: la sesión y qué hacer tras guardar una revisión (recargar lista y Cartera). */
export type PaymentProofReviewHookInput = ApiAccessInput & {
  onReviewed: () => void;
};

/** Entrada de la confirmación de "Validar": el monto escrito. */
export type PaymentProofMontoInput = {
  monto: number;
};

/**
 * Estado de la revisión: qué comprobante se está guardando, cuál espera su monto para validarse (`null` si ninguno),
 * el texto del error del servidor, cambiar el estado (al validar, primero pide el monto) y confirmar o cancelar el
 * monto.
 */
export type PaymentProofReview = {
  updatingId: string | null;
  validating: PaymentProofDto | null;
  saving: boolean;
  error: string | null;
  changeStatus: (input: PaymentProofStatusChangeInput) => Promise<void>;
  confirmValidation: (input: PaymentProofMontoInput) => Promise<void>;
  cancelValidation: () => void;
};

/** Qué ventana de comprobantes está abierta: qué comprobantes pide y su título. */
export type PaymentProofsDialogTarget = {
  scope: PaymentProofScope;
  title: string;
};

/** Entrada de la apertura de la ventana: qué comprobantes y su título. */
export type PaymentProofsDialogOpenInput = PaymentProofsDialogTarget;

/** Estado de la ventana de comprobantes de la Cartera: la abierta (`null` si ninguna), abrirla y cerrarla. */
export type PaymentProofsDialogState = {
  target: PaymentProofsDialogTarget | null;
  open: (input: PaymentProofsDialogOpenInput) => void;
  close: () => void;
};

/** Props de la ventana de comprobantes: su estado, la sesión y qué hacer tras revisar uno (recargar la Cartera). */
export type PaymentProofsDialogProps = ApiAccessInput & {
  proofs: PaymentProofsDialogState;
  onReviewed: () => void;
};

/** Props del contenido de la ventana ya abierta: qué comprobantes, la sesión y qué hacer tras revisar uno. */
export type PaymentProofsBodyProps = ApiAccessInput & {
  target: PaymentProofsDialogTarget;
  onReviewed: () => void;
};

/**
 * Props de la lista de comprobantes ya cargada: la lista, la revisión, el descarte, la sesión y si se muestra de
 * quién es.
 */
export type PaymentProofListProps = ApiAccessInput & {
  list: PaymentProofList;
  review: PaymentProofReview;
  discard: PaymentProofDiscard;
  showOwner: boolean;
};

/**
 * Props de un comprobante de la lista: el comprobante, la sesión, la revisión, el descarte y si se muestra de quién
 * es.
 */
export type PaymentProofItemProps = ApiAccessInput & {
  proof: PaymentProofDto;
  review: PaymentProofReview;
  discard: PaymentProofDiscard;
  showOwner: boolean;
};

/** Props de quién mandó un comprobante (en "Sin crédito ligado"). */
export type PaymentProofOwnerProps = {
  proof: PaymentProofDto;
};

/** Props de la miniatura o enlace del comprobante. */
export type PaymentProofMediaProps = ApiAccessInput & {
  proof: PaymentProofDto;
};

/** Props del formulario del monto al validar: el comprobante y la revisión. */
export type PaymentProofAmountFormProps = {
  proof: PaymentProofDto;
  review: PaymentProofReview;
};
