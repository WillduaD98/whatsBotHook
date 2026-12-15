// Types de los comprobantes de pago que mandan los clientes (`PaymentProof`): persistido, alta desde el bot, listado y
// revisión desde el panel, y su salida (DTO). Solo types (§2); los valores viven en shared/paymentProof.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { PaymentProofSchema } from "../models/PaymentProof.js";
import type { paymentProofListQuerySchema } from "../schemas/paymentProof.schema.js";
import type { PAYMENT_PROOF_REVIEW_STATUSES, PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { CreditContact } from "./credit.types.js";
import type { ClientNumber, CreditNumber } from "./creditNumber.types.js";
import type { DuePaymentDto } from "./creditPayment.types.js";
import type { CalendarDay } from "./date.types.js";
import type { PageWindow } from "./pagination.types.js";
import type { ButtonId, WaId } from "./whatsapp.types.js";

/** Uno de los estados de un comprobante. */
export type PaymentProofStatus = (typeof PAYMENT_PROOF_STATUS)[keyof typeof PAYMENT_PROOF_STATUS];

/** Uno de los estados que acepta la revisión del asesor: todos menos `descartado` (spec-40). */
export type PaymentProofReviewStatus = (typeof PAYMENT_PROOF_REVIEW_STATUSES)[number];

/** Comprobante tal como sale de BD con `.lean()`. */
export type PaymentProofLean = InferSchemaType<typeof PaymentProofSchema> & { _id: Types.ObjectId };

/**
 * Entrada de `receivePaymentProof`: de quién es, su crédito si se conoce, la media ya guardada en el server y si
 * reemplaza al que sigue en revisión (solo tras "Reenviar comprobante", spec-05 #11).
 */
export type CreatePaymentProofInput = {
  waId: WaId;
  numeroCredito?: string | undefined;
  mediaUrl: string;
  mimeType?: string | undefined;
  replacesPending: boolean;
};

/** Entrada de `markLatestPendingAsReturned`: el cliente y el comprobante recién creado, que no se toca. */
export type ReturnPendingProofInput = {
  waId: WaId;
  keepProofId: Types.ObjectId;
};

/** El query string crudo de `GET /api/payment-proofs`, antes de validarlo con Zod (frontera, §17). */
export type PaymentProofListQueryInput = {
  query: unknown;
};

/** La consulta de la lista ya revisada por su schema (spec-37). */
export type PaymentProofListQuery = z.output<typeof paymentProofListQuerySchema>;

/** Qué comprobantes pide el panel (spec-37): los de un crédito de la Cartera, o los de "Sin crédito ligado". */
export type PaymentProofScope = { kind: "credit"; numeroCredito: string } | { kind: "unlinked" };

/** Entrada de `toProofScope`: el crédito pedido (sin revisar su forma) o nada si se pidió "Sin crédito ligado". */
export type PaymentProofScopeQueryInput = Pick<PaymentProofListQuery, "numeroCredito">;

/** Entrada de `listPaymentProofs`: la página ya validada y qué comprobantes se piden (un crédito o "Sin crédito ligado"). */
export type PaymentProofListInput = PageWindow & {
  scope: PaymentProofScope;
};

/** Resultado de leer el query del listado: la entrada válida, o el mensaje (400) de por qué no. */
export type PaymentProofListRequestOutcome = { ok: true; input: PaymentProofListInput } | { ok: false; message: string };

/**
 * Códigos de error de los comprobantes del panel: se pidió un crédito que no existe (404, spec-37); el comprobante
 * no existe (404) o ya no está pendiente para descartarlo, o está descartado y se quiso revisar (409, spec-40); su
 * crédito ya está liquidado y se quiso validar (409, spec-42).
 */
export type PaymentProofErrorCode = "CREDITO_NO_ENCONTRADO" | "COMPROBANTE_NO_ENCONTRADO" | "COMPROBANTE_NO_PENDIENTE" | "CREDITO_LIQUIDADO";

/** Entrada de `PaymentProofError`: qué desenlace de error fue (de él salen el texto y el código HTTP). */
export type PaymentProofErrorInput = {
  paymentProofCode: PaymentProofErrorCode;
};

/** Lo que el panel manda al revisar un comprobante: el id de la ruta y el body crudo (frontera: sin validar). */
export type PaymentProofReviewRequestInput = {
  id: unknown;
  body: {
    status?: unknown;
    monto?: unknown;
  };
};

/**
 * Revisión ya validada de un comprobante: el nuevo estado y, solo al validar, el monto del pago (obligatorio y > 0).
 * Con otro estado el monto que ya tenía se conserva.
 */
export type PaymentProofReviewInput =
  | { id: string; status: typeof PAYMENT_PROOF_STATUS.VALIDADO; monto: number }
  | { id: string; status: Exclude<PaymentProofReviewStatus, typeof PAYMENT_PROOF_STATUS.VALIDADO> };

/** Lo que el panel manda al descartar un comprobante (spec-40): el id de la ruta y el body crudo (debe venir vacío). */
export type PaymentProofDiscardRequestInput = {
  id: unknown;
  body: unknown;
};

/** Los campos del descarte en el DTO (spec-40): quién y cuándo, o `null` los dos. */
export type PaymentProofDiscardFields = Pick<PaymentProofDto, "discardedBy" | "discardedAt">;

/** Descarte ya leído: el id del comprobante (spec-40). */
export type PaymentProofDiscardInput = {
  id: string;
};

/** Resultado de leer el descarte: la entrada válida, o el mensaje (400) de por qué no. */
export type PaymentProofDiscardRequestOutcome = { ok: true; input: PaymentProofDiscardInput } | { ok: false; message: string };

/** Entrada de `discardPaymentProof`: el comprobante y quién lo descarta (del token; spec-40). */
export type PanelPaymentProofDiscardInput = PaymentProofDiscardInput & {
  username: string;
};

/** Entrada de la revisión hacia la cartera (spec-18): el comprobante como estaba antes y la revisión. */
export type ProofReviewApplyInput = {
  previous: PaymentProofLean;
  review: PanelPaymentProofReviewInput;
};

/** Entrada de `reviewPaymentProof`: la revisión validada y quién la hizo (del token; spec-18). */
export type PanelPaymentProofReviewInput = PaymentProofReviewInput & {
  username: string;
};

/** Resultado de leer la revisión que manda el panel: la entrada válida, o el mensaje (400) de por qué no. */
export type PaymentProofReviewRequestOutcome =
  | { ok: true; input: PaymentProofReviewInput }
  | { ok: false; message: string };

/** Resultado de revisar: el comprobante no existe, o ya quedó guardado con su nuevo estado. */
export type PaymentProofReviewOutcome = { found: false } | ({ found: true } & PaymentProofDtoInput);

/** Entrada de `toPaymentProofDto`: el comprobante y el crédito ligado a su teléfono (spec-16; `null` si no tiene). */
export type PaymentProofDtoInput = {
  proof: PaymentProofLean;
  creditContact: CreditContact | null;
  /** El pago que toca del crédito ligado (spec-18), para la línea de contexto al validar; `null` si no tiene cartera. */
  duePayment: DuePaymentDto | null;
  /** El crédito al que quedó ligado (spec-56 E1c); `null` si ninguno de sus créditos ligados tiene cartera. */
  linkedCredit: ProofLinkedCredit | null;
};

/**
 * El crédito al que quedó ligado un comprobante (spec-56 E1c, con la regla de spec-37: el primero de sus créditos
 * ligados que tiene cartera) y su número de cliente (`null` si todavía no tiene).
 */
export type ProofLinkedCredit = {
  creditNumber: CreditNumber;
  clientNumber: ClientNumber | null;
};

/**
 * Entrada de `toProofLinkedCredit`: los créditos ligados del comprobante en orden, las carteras leídas (por número de
 * crédito) y el número de cliente de cada crédito leído.
 */
export type ProofLinkedCreditInput = {
  numbers: readonly CreditNumber[];
  withPayment: ReadonlyMap<CreditNumber, DuePaymentDto>;
  clientNumbers: ReadonlyMap<CreditNumber, ClientNumber | null>;
};

/** Entrada de `withCreditContacts` (paymentProof.service): los comprobantes a los que se les lee el crédito. */
export type PaymentProofCreditsInput = {
  proofs: readonly PaymentProofLean[];
};

/** Resultado de la revisión que se le avisa al cliente: validado (con su monto) o rechazado. */
export type PaymentProofReviewResult =
  | { status: typeof PAYMENT_PROOF_STATUS.VALIDADO; monto: number }
  | { status: typeof PAYMENT_PROOF_STATUS.RECHAZADO };

/**
 * Entrada del aviso al cliente: a quién, qué resultado tuvo la revisión, el id del comprobante (va en el botón del
 * rechazo) y el día del pago al que era (`null` = sin pago ligado; spec-19).
 */
export type PaymentProofNotifyInput = {
  waId: WaId;
  result: PaymentProofReviewResult;
  proofId: string;
  paymentDay: CalendarDay | null;
};

/** Entrada del aviso de rechazo (spec-19): el teléfono de contacto (vacío = sin teléfono) y el día del pago, si hay. */
export type RejectedMessageInput = {
  contactTel: string;
  paymentDay: CalendarDay | null;
};

/** Entrada de lo que se guarda al revisar: la revisión y el día del pago calculado para el rechazo. */
export type PaymentProofReviewChangesInput = {
  review: PaymentProofReviewInput;
  rejectedPaymentDay: CalendarDay | null;
};

/** Lo que se guarda al revisar: el estado, el monto (solo al validar) y el día del pago (solo al rechazar). */
export type PaymentProofReviewChanges =
  | { status: typeof PAYMENT_PROOF_STATUS.VALIDADO; monto: number }
  | { status: typeof PAYMENT_PROOF_STATUS.RECHAZADO; rejectedPaymentDay: CalendarDay | null }
  | { status: Exclude<PaymentProofReviewStatus, typeof PAYMENT_PROOF_STATUS.VALIDADO | typeof PAYMENT_PROOF_STATUS.RECHAZADO> };

/** Entrada del día del pago de un comprobante que se rechaza: la revisión que manda el panel. */
export type RejectedPaymentDayInput = {
  review: PaymentProofReviewInput;
};

/** Entrada de las lecturas por id de comprobante (el del botón del rechazo puede no ser válido). */
export type PaymentProofIdInput = {
  proofId: string;
};

/** Entrada de `findRejectedPaymentDay`: el comprobante del botón y quién lo tocó (debe ser suyo, §23). */
export type RejectedProofOwnerInput = PaymentProofIdInput & {
  waId: WaId;
};

/** Entrada del motivo de la atención pedida con el botón del rechazo: el día del pago, si hay. */
export type RejectedProofReasonInput = {
  paymentDay: CalendarDay | null;
};

/** Entrada de la lectura del botón del rechazo: el id del botón que tocó el cliente, si tocó uno. */
export type RejectedProofButtonReadInput = {
  interactiveBtnId: ButtonId | undefined;
};

/**
 * Entrada de la lectura de lo que liga un comprobante a sus créditos: su teléfono y el número que mandó el cliente
 * (para traducirlo si es su número de cliente, spec-56 E1c).
 */
export type ProofLinksReadInput = {
  proof: Pick<PaymentProofLean, "waId" | "numeroCredito">;
};

/** Comprobante leído solo para el rechazo: su estado y el día de pago guardado (si ya estaba rechazado). */
export type RejectedProofLean = Pick<PaymentProofLean, "status" | "rejectedPaymentDay">;

/** Entrada de la decisión de aviso: la revisión hecha y el estado que tenía el comprobante antes. */
export type PaymentProofNotifyDecisionInput = {
  review: PaymentProofReviewInput;
  previousStatus: PaymentProofStatus;
};

/** Entrada del mensaje de comprobante validado: el monto del pago. */
export type ValidatedMessageInput = {
  monto: number;
};

/** Comprobante tal como lo ve el panel: lo que muestra la lista más su `id` (sin `_id` ni `__v`). */
export type PaymentProofDto = {
  id: string;
  waId: string;
  numeroCredito: string | null;
  mediaUrl: string;
  mimeType: string | null;
  status: PaymentProofStatus;
  /** Monto con que se validó (spec-37: se muestra en la lista); `null` si no se ha validado. */
  monto: number | null;
  /** Fecha de recepción en ISO (el panel la usa en el nombre de descarga). */
  createdAt: string;
  /** Quién lo descartó (spec-40); `null` si no se ha descartado. */
  discardedBy: string | null;
  /** Cuándo se descartó, en ISO (spec-40); `null` si no se ha descartado. */
  discardedAt: string | null;
  /** Nombre del titular según el CSV de créditos (spec-16); `null` si su teléfono no está ligado a un crédito. */
  creditName: string | null;
  /** Número del crédito ligado a su teléfono; el panel lo muestra si el cliente no mandó `numeroCredito`. */
  creditNumber: string | null;
  /** El pago que toca del crédito ligado (spec-18): día, lo que toca y lo pendiente; `null` si no tiene cartera. */
  duePayment: DuePaymentDto | null;
  /** El crédito al que quedó ligado (spec-56 E1c) con su número de cliente; `null` si no quedó ligado a ninguno. */
  linkedCredit: ProofLinkedCredit | null;
};
