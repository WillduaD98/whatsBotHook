// Liga comprobante → crédito de la Cartera, en lote y sin BD (spec-37): la misma regla con que se aplica un comprobante
// (spec-18, `applyProofReviewSafely`): el crédito que ya lo tiene aplicado o, si ninguno, el primero de sus créditos
// ligados (`linkedCreditNumbers`) que tenga cartera. Un comprobante cuenta para un solo crédito. También los conteos
// de "por revisar" y el orden de la lista del panel (primero los por revisar, después los más nuevos).
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { PaymentProofLean } from "../types/paymentProof.types.js";
import type {
  PendingProofCounts,
  PendingProofCountsInput,
  ProofCreditTargetInput,
  ProofInPortfolioInput,
  ProofLinkedNumbersInput,
  ProofOwnersInput,
  ProofReviewGroupInput,
  ProofReviewOrderInput,
  ProofScopeMatchInput
} from "../types/proofLink.types.js";
import { proofTranslationsOf } from "./clientNumberTranslation.mapper.js";
import { creditContactOf } from "./credit.mapper.js";
import { linkedCreditNumbers, proofCandidateNumbers } from "./creditPayment.mapper.js";

/**
 * Los créditos ligados a un comprobante, en orden: el número que mandó (traducido si es su número de cliente, spec-56
 * E1c) y el crédito de su teléfono (spec-16).
 */
export function linkedNumbersOfProof(input: ProofLinkedNumbersInput): string[] {
  const { proof, contacts } = input;
  const phoneCreditNumber = creditContactOf({ contacts, waId: proof.waId })?.creditNumber ?? null;
  const translations = proofTranslationsOf({ translations: input.translations, waId: proof.waId });
  return linkedCreditNumbers({ proofNumber: proof.numeroCredito, phoneCreditNumber, translations });
}

/** Qué crédito tiene ya aplicado cada comprobante (id → crédito), en el pago que toca o en uno cerrado. */
export function toProofOwners(input: ProofOwnersInput): ReadonlyMap<string, string> {
  const owners = new Map<string, string>();
  for (const row of input.rows) {
    const applications = [...row.applications, ...row.history.flatMap((closed) => closed.applications)];
    for (const application of applications) {
      if (application.proofId && !owners.has(application.proofId)) owners.set(application.proofId, row.numeroCredito);
    }
  }
  return owners;
}

/** El crédito al que cuenta el comprobante: quien ya lo tiene aplicado, o el primero ligado con cartera; si no, `null`. */
export function proofCreditTarget(input: ProofCreditTargetInput): string | null {
  const candidates = proofCandidateNumbers({ owner: input.owners.get(input.proofId) ?? null, linkedNumbers: input.linkedNumbers });
  return candidates.find((numero) => input.withPortfolio.has(numero)) ?? null;
}

/** El comprobante sale en una fila de la Cartera: su crédito tiene cartera y está activo (si no, "Sin crédito ligado"). */
export function isInPortfolio(input: ProofInPortfolioInput): boolean {
  return input.target !== null && input.activeNumbers.has(input.target);
}

/**
 * El comprobante entra en lo que pidió el panel: en un crédito, si la regla lo liga a ese crédito; en "Sin crédito
 * ligado", si no sale en ninguna fila de la Cartera.
 */
export function isInScope(input: ProofScopeMatchInput): boolean {
  const { scope, target, activeNumbers } = input;
  if (scope.kind === "credit") return target === scope.numeroCredito;
  return !isInPortfolio({ target, activeNumbers });
}

/** Cuántos por revisar tiene cada crédito de la Cartera, su total y cuántos quedan en "Sin crédito ligado". */
export function toPendingProofCounts(input: PendingProofCountsInput): PendingProofCounts {
  const byCredit = new Map<string, number>();
  let unlinkedTotal = 0;
  for (const target of input.targets.values()) {
    if (target !== null && input.activeNumbers.has(target)) {
      byCredit.set(target, (byCredit.get(target) ?? 0) + 1);
    } else {
      unlinkedTotal += 1;
    }
  }
  const portfolioTotal = [...byCredit.values()].reduce((total, count) => total + count, 0);
  return { byCredit, portfolioTotal, unlinkedTotal };
}

/**
 * Grupo del comprobante en la lista: 0 si está por revisar (va arriba), 1 si ya se revisó y 2 si se descartó (al
 * final, spec-40).
 */
function reviewGroupOf(input: ProofReviewGroupInput): number {
  if (input.proof.status === PAYMENT_PROOF_STATUS.PENDIENTE) return 0;
  return input.proof.status === PAYMENT_PROOF_STATUS.DESCARTADO ? 2 : 1;
}

/** Primero los por revisar, después los revisados y al final los descartados; en cada grupo, los más nuevos primero. */
export function sortProofsForReview(input: ProofReviewOrderInput): PaymentProofLean[] {
  return [...input.proofs].sort(
    (a, b) => reviewGroupOf({ proof: a }) - reviewGroupOf({ proof: b }) || b.createdAt.getTime() - a.createdAt.getTime()
  );
}
