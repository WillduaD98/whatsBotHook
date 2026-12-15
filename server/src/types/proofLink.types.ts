// Types de la liga comprobante → crédito de la Cartera (spec-37): lo que se lee para ligar muchos comprobantes a la
// vez con la misma regla con que se aplican (spec-18: el crédito que ya lo tiene aplicado, o el primero ligado con
// cartera), los conteos de "por revisar" y el alcance de la lista de comprobantes del panel. Solo types (§2).
import type { ClientNumberTranslations } from "./clientNumber.types.js";
import type { CreditContact, CreditLean } from "./credit.types.js";
import type { CreditPaymentLean } from "./creditPayment.types.js";
import type { PaymentProofLean, PaymentProofScope } from "./paymentProof.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Lo que hace falta de un comprobante para ligarlo: su id, su teléfono y el número que mandó (si mandó). */
export type ProofLinkLean = Pick<PaymentProofLean, "_id" | "waId" | "numeroCredito">;

/** Entrada de `readProofCreditTargets`: los comprobantes que se ligan juntos. */
export type ProofLinksInput = {
  proofs: readonly ProofLinkLean[];
};

/** El crédito al que cuenta cada comprobante (por su id en texto); `null` = ningún crédito ligado tiene cartera. */
export type ProofCreditTargets = ReadonlyMap<string, string | null>;

/** Una cartera leída solo para saber qué comprobantes ya tiene aplicados (en el pago que toca o en los cerrados). */
export type ProofOwnerRowLean = Pick<CreditPaymentLean, "numeroCredito" | "applications" | "history">;

/** Entrada de `toProofOwners`: las carteras que tienen aplicado alguno de los comprobantes. */
export type ProofOwnersInput = {
  rows: readonly ProofOwnerRowLean[];
};

/** Entrada de `linkedNumbersOfProof`: el comprobante y los créditos ligados a cada teléfono (spec-16). */
export type ProofLinkedNumbersInput = {
  proof: ProofLinkLean;
  contacts: ReadonlyMap<WaId, CreditContact>;
  /** Las traducciones de número de cliente de todos los teléfonos de la lista (spec-56 E1c). */
  translations: ClientNumberTranslations;
};

/**
 * Entrada de `proofCreditTarget`: el id del comprobante, sus créditos ligados en orden (`linkedCreditNumbers`), quién
 * lo tiene ya aplicado (id → crédito) y qué créditos tienen cartera.
 */
export type ProofCreditTargetInput = {
  proofId: string;
  linkedNumbers: readonly string[];
  owners: ReadonlyMap<string, string>;
  withPortfolio: ReadonlySet<string>;
};

/** Entrada de la lectura de créditos activos: los números que se revisan. */
export type ActiveCreditNumbersInput = {
  numbers: readonly string[];
};

/** Entrada de `isInPortfolio`: el crédito al que cuenta el comprobante y los créditos activos (los de la Cartera). */
export type ProofInPortfolioInput = {
  target: string | null;
  activeNumbers: ReadonlySet<string>;
};

/** Entrada de la lectura de los créditos activos entre los que cuentan unos comprobantes. */
export type ProofTargetsInput = {
  targets: ProofCreditTargets;
};

/** Entrada de `toPendingProofCounts`: el crédito de cada comprobante por revisar y los créditos activos. */
export type PendingProofCountsInput = ProofTargetsInput & {
  activeNumbers: ReadonlySet<string>;
};

/** Entrada de `isInScope`: lo que pidió el panel, el crédito al que cuenta el comprobante y los créditos activos. */
export type ProofScopeMatchInput = ProofInPortfolioInput & {
  scope: PaymentProofScope;
};

/**
 * Los comprobantes por revisar (spec-37): cuántos tiene cada crédito de la Cartera, el total de la Cartera y los de
 * "Sin crédito ligado" (sin crédito con cartera, o de un crédito inactivo o liquidado).
 */
export type PendingProofCounts = {
  byCredit: ReadonlyMap<string, number>;
  portfolioTotal: number;
  unlinkedTotal: number;
};

/** Entrada de `readScopedProofs`: qué comprobantes se piden. */
export type PaymentProofScopeInput = {
  scope: PaymentProofScope;
};

/** Entrada de la lectura de los candidatos de un crédito: su número (solo dígitos). */
export type CreditProofCandidatesInput = {
  numeroCredito: string;
};

/** Un crédito leído solo por su teléfono, para buscar los comprobantes mandados desde él. */
export type CreditPhoneLean = Pick<CreditLean, "waId">;

/**
 * Los comprobantes de un alcance, ya ligados y en el orden de la lista; `found: false` si se pidió un crédito que no
 * existe (404).
 */
export type ScopedProofsOutcome = { found: false } | { found: true; proofs: PaymentProofLean[] };

/** Entrada de `reviewGroupOf`: un comprobante de la lista. */
export type ProofReviewGroupInput = {
  proof: PaymentProofLean;
};

/** Entrada de `sortProofsForReview`: los comprobantes a ordenar. */
export type ProofReviewOrderInput = {
  proofs: readonly PaymentProofLean[];
};
