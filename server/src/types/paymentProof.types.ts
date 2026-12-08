// Types de los comprobantes de pago que mandan los clientes (`PaymentProof`): persistido, alta desde el bot, listado y
// revisión desde el panel, y su salida (DTO). Solo types (§2); los valores viven en shared/paymentProof.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { PaymentProofSchema } from "../models/PaymentProof.js";
import type { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { CreditContact } from "./credit.types.js";
import type { PageQueryInput, PageWindow } from "./pagination.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Uno de los estados de un comprobante. */
export type PaymentProofStatus = (typeof PAYMENT_PROOF_STATUS)[keyof typeof PAYMENT_PROOF_STATUS];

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

/** Parámetros crudos del query string de `GET /api/payment-proofs`, antes de validarlos (frontera, §17). */
export type PaymentProofListQueryInput = PageQueryInput & {
  status: unknown;
};

/** Entrada de `listPaymentProofs`: la página ya validada y el estado por el que se filtra (`null` = todos). */
export type PaymentProofListInput = PageWindow & {
  status: PaymentProofStatus | null;
};

/** Resultado de leer el query del listado: la entrada válida, o el mensaje (400) de por qué no. */
export type PaymentProofListRequestOutcome = { ok: true; input: PaymentProofListInput } | { ok: false; message: string };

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
  | { id: string; status: Exclude<PaymentProofStatus, typeof PAYMENT_PROOF_STATUS.VALIDADO> };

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
};

/** Entrada de `withCreditContacts` (paymentProof.service): los comprobantes a los que se les lee el crédito. */
export type PaymentProofCreditsInput = {
  proofs: readonly PaymentProofLean[];
};

/** Resultado de la revisión que se le avisa al cliente: validado (con su monto) o rechazado. */
export type PaymentProofReviewResult =
  | { status: typeof PAYMENT_PROOF_STATUS.VALIDADO; monto: number }
  | { status: typeof PAYMENT_PROOF_STATUS.RECHAZADO };

/** Entrada del aviso al cliente: a quién y qué resultado tuvo la revisión. */
export type PaymentProofNotifyInput = {
  waId: WaId;
  result: PaymentProofReviewResult;
};

/** Entrada de la decisión de aviso: la revisión hecha y el estado que tenía el comprobante antes. */
export type PaymentProofNotifyDecisionInput = {
  review: PaymentProofReviewInput;
  previousStatus: PaymentProofStatus;
};

/** Entrada del mensaje de comprobante validado: el monto del pago. */
export type ValidatedMessageInput = {
  monto: number;
};

/** Comprobante tal como lo ve el panel: lo que muestra la tabla más su `id` (sin `_id`, `__v` ni monto). */
export type PaymentProofDto = {
  id: string;
  waId: string;
  numeroCredito: string | null;
  mediaUrl: string;
  mimeType: string | null;
  status: PaymentProofStatus;
  /** Fecha de recepción en ISO (el panel la usa en el nombre de descarga). */
  createdAt: string;
  /** Nombre del titular según el CSV de créditos (spec-16); `null` si su teléfono no está ligado a un crédito. */
  creditName: string | null;
  /** Número del crédito ligado a su teléfono; el panel lo muestra si el cliente no mandó `numeroCredito`. */
  creditNumber: string | null;
};
