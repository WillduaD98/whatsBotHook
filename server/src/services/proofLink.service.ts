// Liga comprobante → crédito de la Cartera, leída en lote (spec-37): a qué crédito cuenta cada comprobante con la misma
// regla con que se aplica (spec-18; la parte pura vive en proofLink.mapper, que usa `linkedCreditNumbers`), los
// conteos de "por revisar" de la Cartera y de "Sin crédito ligado", y los comprobantes de un crédito o de ese apartado
// para la lista del panel. Pocas lecturas por llamada, nunca una por comprobante ni por cliente. Solo lee.
import {
  isInScope,
  linkedNumbersOfProof,
  proofCreditTarget,
  sortProofsForReview,
  toPendingProofCounts,
  toProofOwners
} from "../mappers/proofLink.mapper.js";
import { typedProofNumbers } from "../mappers/clientNumberTranslation.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { PaymentProof } from "../models/PaymentProof.js";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { PaymentProofLean } from "../types/paymentProof.types.js";
import type {
  ActiveCreditNumbersInput,
  CreditPhoneLean,
  CreditProofCandidatesInput,
  PaymentProofScopeInput,
  PendingProofCounts,
  ProofCreditTargets,
  ProofLinkLean,
  ProofLinksInput,
  ProofOwnerRowLean,
  ProofTargetsInput,
  ScopedProofsOutcome
} from "../types/proofLink.types.js";
import { waIdListVariants } from "../utils/normalize.js";
import { readClientNumberTranslations } from "./clientNumberTranslation.service.js";
import { readCreditNamesByWaId } from "./credit.service.js";
import { proofOwnerFilter } from "./creditPaymentFilters.js";

/**
 * El crédito al que cuenta cada comprobante (id → crédito, o `null`): lee de una vez el crédito de cada teléfono, quién
 * los tiene ya aplicados y qué créditos ligados tienen cartera.
 */
export async function readProofCreditTargets(input: ProofLinksInput): Promise<ProofCreditTargets> {
  if (input.proofs.length === 0) return new Map();
  const [contacts, translations] = await Promise.all([
    readCreditNamesByWaId({ waIds: input.proofs.map((proof) => proof.waId) }),
    readClientNumberTranslations({ typed: typedProofNumbers(input) })
  ]);
  const linked = input.proofs.map((proof) => ({
    proofId: proof._id.toString(),
    linkedNumbers: linkedNumbersOfProof({ proof, contacts, translations })
  }));
  const [ownerRows, withPortfolio] = await Promise.all([
    CreditPayment.find(proofOwnerFilter({ proofIds: linked.map((item) => item.proofId) }), { numeroCredito: 1, applications: 1, history: 1 }).lean<
      ProofOwnerRowLean[]
    >(),
    CreditPayment.distinct("numeroCredito", { numeroCredito: { $in: [...new Set(linked.flatMap((item) => item.linkedNumbers))] } })
  ]);
  const owners = toProofOwners({ rows: ownerRows });
  const portfolio = new Set([...withPortfolio, ...owners.values()]);
  return new Map(linked.map((item) => [item.proofId, proofCreditTarget({ ...item, owners, withPortfolio: portfolio })]));
}

/** Cuáles de esos créditos están activos (los que muestra la Cartera; los inactivos o liquidados no salen). */
async function readActiveCreditNumbers(input: ActiveCreditNumbersInput): Promise<ReadonlySet<string>> {
  if (input.numbers.length === 0) return new Set();
  return new Set(await Credit.distinct("numeroCredito", { numeroCredito: { $in: [...input.numbers] }, activo: true }));
}

/** Los créditos activos entre los que cuentan esos comprobantes. */
async function readTargetsInPortfolio(input: ProofTargetsInput): Promise<ReadonlySet<string>> {
  const numbers = [...new Set([...input.targets.values()].flatMap((target) => (target ? [target] : [])))];
  return readActiveCreditNumbers({ numbers });
}

/**
 * Los comprobantes por revisar (spec-37): cuántos tiene cada crédito de la Cartera, su total y los de "Sin crédito
 * ligado". Se leen todos los pendientes una sola vez; no dependen de la búsqueda ni de la pestaña.
 */
export async function readPendingProofCounts(): Promise<PendingProofCounts> {
  const proofs = await PaymentProof.find({ status: PAYMENT_PROOF_STATUS.PENDIENTE }, { waId: 1, numeroCredito: 1 }).lean<ProofLinkLean[]>();
  const targets = await readProofCreditTargets({ proofs });
  const activeNumbers = await readTargetsInPortfolio({ targets });
  return toPendingProofCounts({ targets, activeNumbers });
}

/**
 * Los comprobantes que podrían ser de un crédito: los que mandaron su número, los de sus teléfonos (en las dos formas,
 * 52/521) y los que su cartera ya tiene aplicados. `null` si el crédito no existe.
 */
async function readCreditProofCandidates(input: CreditProofCandidatesInput): Promise<PaymentProofLean[] | null> {
  const { numeroCredito } = input;
  const [credits, payment] = await Promise.all([
    Credit.find({ numeroCredito }, { waId: 1 }).lean<CreditPhoneLean[]>(),
    CreditPayment.findOne({ numeroCredito }, { numeroCredito: 1, applications: 1, history: 1 }).lean<ProofOwnerRowLean>()
  ]);
  if (credits.length === 0) return null;
  const waIds = waIdListVariants({ waIds: credits.flatMap((credit) => (credit.waId ? [credit.waId] : [])) });
  const appliedIds = payment ? [...toProofOwners({ rows: [payment] }).keys()] : [];
  return PaymentProof.find({ $or: [{ numeroCredito }, { waId: { $in: waIds } }, { _id: { $in: appliedIds } }] }).lean<PaymentProofLean[]>();
}

/**
 * Los comprobantes de un crédito (los que la regla le liga a él) o los de "Sin crédito ligado" (los que no salen en
 * ninguna fila de la Cartera), primero los por revisar y después los más nuevos. `found: false` si el crédito no existe.
 */
export async function readScopedProofs(input: PaymentProofScopeInput): Promise<ScopedProofsOutcome> {
  const { scope } = input;
  const candidates =
    scope.kind === "credit"
      ? await readCreditProofCandidates({ numeroCredito: scope.numeroCredito })
      : await PaymentProof.find({}).lean<PaymentProofLean[]>();
  if (!candidates) return { found: false };
  const targets = await readProofCreditTargets({ proofs: candidates });
  const activeNumbers = scope.kind === "unlinked" ? await readTargetsInPortfolio({ targets }) : new Set<string>();
  const kept = candidates.filter((proof) => isInScope({ scope, target: targets.get(proof._id.toString()) ?? null, activeNumbers }));
  return { found: true, proofs: sortProofsForReview({ proofs: kept }) };
}
