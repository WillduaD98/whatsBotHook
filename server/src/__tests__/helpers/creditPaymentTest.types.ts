// Types de los tests de la cartera del producto semanal (spec-18 B1). Solo types (CLAUDE.md §2).
import type { Types } from 'mongoose';
import type { CreditPaymentLean, CreditPaymentState } from '../../types/creditPayment.types.js';

/** Documento guardado en la BD falsa de `CreditPayment`. */
export type CreditPaymentDocFixture = CreditPaymentLean;

/** Filtro con que el service lee o escribe un `CreditPayment` (por número, o por `_id` + `revision`). */
export type CreditPaymentFilterFixture = {
  numeroCredito?: string;
  _id?: Types.ObjectId;
  revision?: number;
  // spec-18 "Bug de Tests": el crédito donde quedó aplicado un comprobante (en el pago que toca o en uno cerrado).
  $or?: ProofIdFilterFixture[];
};

/** Una rama del `$or` que busca un comprobante aplicado, por su id. */
export type ProofIdFilterFixture = {
  'applications.proofId'?: string;
  'history.applications.proofId'?: string;
};

/** Actualización con que el service guarda un estado nuevo (concurrencia optimista). */
export type CreditPaymentUpdateFixture = {
  $set: CreditPaymentState;
  $inc: { revision: number };
};

/** Documento que crea el service (el estado del CSV con su número). */
export type CreditPaymentCreateFixture = CreditPaymentState & {
  numeroCredito: string;
};

/** Entrada de `givenCreditPayment`: el número del crédito y su estado guardado. */
export type GivenCreditPaymentInput = {
  numeroCredito: string;
  state: CreditPaymentState;
};

/** Entrada de `storedPayment`: el número del crédito. */
export type StoredPaymentInput = {
  numeroCredito: string;
};

/** Entrada de `holdsProof` (helpers/creditPaymentStore.ts): un documento guardado y el id del comprobante. */
export type HoldsProofInput = {
  doc: CreditPaymentDocFixture;
  proofId: string;
};
