// Escrituras de la cartera del producto semanal (`CreditPayment`, spec-18 B1): el pago de cada fila del CSV, los
// comprobantes que se validan o se deshacen en el panel, el "Pago físico" y "Actualizar monto". Cada escritura lee el
// documento, calcula el estado nuevo con las transiciones puras (creditPayment.mapper) y lo guarda solo si nadie lo
// cambió entretanto (`revision`, concurrencia optimista, §12); si alguien lo cambió, vuelve a leer y recalcula.
import {
  applyCsvPayment,
  applyPayment,
  linkedCreditNumbers,
  proofPaymentDay,
  reviewProofPayment,
  toCreditPaymentState,
  toDuePaymentDto,
  updateAmount
} from "../mappers/creditPayment.mapper.js";
import type { FilterQuery } from "mongoose";
import { CreditPayment } from "../models/CreditPayment.js";
import { CREDIT_PAYMENT_REASONS } from "../shared/credit.constants.js";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import { CREDIT_PAYMENT_WRITE_ATTEMPTS } from "../shared/limits.constants.js";
import type {
  AmountDueChangeInput,
  CreditPaymentLean,
  CreditPaymentLookupInput,
  CreditPaymentMutateInput,
  CreditPaymentMutateOutcome,
  CsvPaymentsWriteInput,
  CsvPaymentWriteInput,
  DuePaymentDto,
  DuePaymentsInput,
  LinkedProofMutationInput,
  PhysicalPaymentInput,
  ProofOwnerLookupInput,
  ProofPaymentDayInput,
  ProofReviewPortfolioInput
} from "../types/creditPayment.types.js";
import type { UpsertCreditsError } from "../types/credit.types.js";
import type { CalendarDay } from "../types/date.types.js";
import { todayInMexico } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { applyPendingStreakEffectsSafely } from "./creditStreak.service.js";

const log = createLogger("creditPayment");

/** El pago de un crédito por su número, o `null` si aún no tiene cartera. */
async function readCreditPayment(input: CreditPaymentLookupInput): Promise<CreditPaymentLean | null> {
  return CreditPayment.findOne({ numeroCredito: input.numeroCredito }).lean<CreditPaymentLean>();
}

/**
 * Cambia la cartera de un crédito sin pisar otra escritura: lee, calcula y guarda solo si `revision` sigue igual; si
 * cambió, repite hasta `CREDIT_PAYMENT_WRITE_ATTEMPTS` veces y después falla (500, falla nuestra). Si el panel mandó el
 * día que vio y el pago ya es otro, no escribe (`DUE_DAY_CHANGED`). Una mutación que no cambia nada no escribe. Ya
 * guardada, aplica en el perfil del piloto los efectos de racha que quedaron pendientes (spec-33; nunca falla por eso).
 */
export async function mutateCreditPayment(input: CreditPaymentMutateInput): Promise<CreditPaymentMutateOutcome> {
  for (let attempt = 0; attempt < CREDIT_PAYMENT_WRITE_ATTEMPTS; attempt++) {
    const current = await readCreditPayment(input);
    if (!current) return { kind: "NOT_FOUND" };
    if (input.expectedDueDay && current.dueDay !== input.expectedDueDay) return { kind: "DUE_DAY_CHANGED" };
    const next = input.mutate(toCreditPaymentState({ payment: current }));
    if (!next) return { kind: "SAVED", payment: current };
    const saved = await CreditPayment.findOneAndUpdate(
      { _id: current._id, revision: current.revision },
      { $set: next, $inc: { revision: 1 } },
      { new: true }
    ).lean<CreditPaymentLean>();
    if (!saved) continue;
    await applyPendingStreakEffectsSafely({ payment: saved });
    return { kind: "SAVED", payment: saved };
  }
  throw new Error("La cartera del crédito cambió en cada intento de escritura");
}

/** El pago de una fila del CSV: sobre la cartera que ya tenía el crédito, o una nueva si no tenía (spec-18, regla 1). */
async function writeCsvPayment(input: CsvPaymentWriteInput): Promise<void> {
  const { payment, now } = input;
  const outcome = await mutateCreditPayment({
    numeroCredito: payment.numeroCredito,
    mutate: (state) => applyCsvPayment({ state, payment, now })
  });
  if (outcome.kind !== "NOT_FOUND") return;
  try {
    await CreditPayment.create({ numeroCredito: payment.numeroCredito, ...applyCsvPayment({ state: null, payment, now }) });
  } catch (error) {
    if (!isDuplicateKeyError({ error })) throw error;
    await writeCsvPayment(input);
  }
}

/**
 * Escribe la fecha y el monto de cada fila válida del CSV ("el CSV manda"), en paralelo (cada una es otro crédito). Una
 * fila que no se pudo escribir no detiene la carga: regresa en los errores del reporte con su fila.
 */
export async function writeCsvPayments(input: CsvPaymentsWriteInput): Promise<UpsertCreditsError[]> {
  const now = new Date();
  const results = await Promise.allSettled(input.payments.map((payment) => writeCsvPayment({ payment, now })));
  const failed = input.payments.filter((_payment, index) => results[index]?.status === "rejected");
  if (failed.length > 0) log.warn("Pagos del CSV que no se pudieron escribir", { count: failed.length });
  return failed.map((payment) => ({ fila: payment.fila, motivo: CREDIT_PAYMENT_REASONS.writeFailed }));
}

/** Aplica el cambio al primer crédito ligado que tenga cartera; `false` si ninguno tiene. */
async function mutateFirstLinked(input: LinkedProofMutationInput): Promise<boolean> {
  for (const numeroCredito of input.numbers) {
    const outcome = await mutateCreditPayment({ numeroCredito, mutate: input.mutate });
    if (outcome.kind === "SAVED") return true;
  }
  return false;
}

/**
 * El crédito que ya tiene aplicado ese comprobante (en el pago que toca o en uno cerrado), o `null` si ninguno. Puede
 * no ser el primero ligado con cartera: el número del comprobante pudo tener cartera después de aplicarse al del
 * teléfono (bug de Tests, ronda 2).
 */
async function findProofOwner(input: ProofOwnerLookupInput): Promise<string | null> {
  const owner = await CreditPayment.findOne(proofOwnerFilter(input), { numeroCredito: 1 }).lean<Pick<CreditPaymentLean, "numeroCredito">>();
  return owner?.numeroCredito ?? null;
}

/** Filtro de la cartera que tiene aplicado un comprobante, en el pago que toca o en uno cerrado (con índice). */
function proofOwnerFilter(input: ProofOwnerLookupInput): FilterQuery<CreditPaymentLean> {
  return { $or: [{ "applications.proofId": input.proofId }, { "history.applications.proofId": input.proofId }] };
}

/**
 * El día del pago al que era un comprobante que se rechaza (spec-19): el del pago donde está aplicado, o el que toca
 * del primer crédito ligado con cartera; `null` si ninguno. Un error de lectura sube: quien la llama decide (el
 * rechazo la protege para no fallar la revisión).
 */
export async function findProofPaymentDay(input: ProofPaymentDayInput): Promise<CalendarDay | null> {
  const proofId = input.proof._id.toString();
  const owner = await CreditPayment.findOne(proofOwnerFilter({ proofId })).lean<CreditPaymentLean>();
  if (owner) return proofPaymentDay({ state: owner, proofId });
  const numbers = linkedCreditNumbers({ proofNumber: input.proof.numeroCredito, phoneCreditNumber: input.phoneCreditNumber });
  const payments = await CreditPayment.find({ numeroCredito: { $in: numbers } }, { numeroCredito: 1, dueDay: 1 }).lean<
    Pick<CreditPaymentLean, "numeroCredito" | "dueDay">[]
  >();
  const linked = numbers.map((numero) => payments.find((payment) => payment.numeroCredito === numero)).find(Boolean);
  return linked?.dueDay ?? null;
}


/**
 * Lleva a la cartera la revisión de un comprobante (spec-18) en UNA sola escritura condicionada por `revision`
 * (`reviewProofPayment`): si antes estaba validado, se deshace lo que aplicó; si ahora quedó validado, se aplica su
 * monto al pago que toca, con el día en que llegó, y un comprobante ya aplicado no se suma dos veces (doble clic o
 * revisiones en desorden). Si algún crédito ya lo tiene aplicado, todo pasa en ese crédito (nunca queda contado en
 * dos); si no, en el primero ligado con cartera. Nunca hace fallar la revisión: el comprobante ya quedó guardado
 * (decisión 6).
 */
export async function applyProofReviewSafely(input: ProofReviewPortfolioInput): Promise<void> {
  const proofId = input.proof._id.toString();
  try {
    const owner = await findProofOwner({ proofId });
    const numbers = owner ? [owner] : linkedCreditNumbers({ proofNumber: input.proof.numeroCredito, phoneCreditNumber: input.phoneCreditNumber });
    const { now, username, validatedAmount } = input;
    const wasValidated = input.proof.status === PAYMENT_PROOF_STATUS.VALIDADO;
    const validated =
      validatedAmount === null ? null : { amount: validatedAmount, paidOn: todayInMexico({ now: input.proof.createdAt }), by: username };
    if (!wasValidated && !validated) return;
    const applied = await mutateFirstLinked({
      numbers,
      mutate: (state) => reviewProofPayment({ state, proofId, wasValidated, validated, now })
    });
    if (!applied) log.info("Comprobante sin crédito ligado; no se aplica a la cartera", { proofId });
  } catch (error) {
    log.warn("No se pudo aplicar el comprobante a la cartera", { proofId, error: toSafeErrorFields(error) });
  }
}

/** El pago que toca de cada crédito de una lista, para la línea de contexto al validar (una sola consulta). */
export async function readDuePayments(input: DuePaymentsInput): Promise<ReadonlyMap<string, DuePaymentDto>> {
  if (input.numerosCredito.length === 0) return new Map();
  const payments = await CreditPayment.find({ numeroCredito: { $in: [...input.numerosCredito] } }).lean<CreditPaymentLean[]>();
  return new Map(payments.map((payment) => [payment.numeroCredito, toDuePaymentDto({ payment })]));
}

/** "Pago físico" (spec-18): se aplica al pago que vio el panel (primero a un faltante, si hay), con quién lo registró. */
export async function registerPhysicalPayment(input: PhysicalPaymentInput): Promise<CreditPaymentMutateOutcome> {
  const now = new Date();
  return mutateCreditPayment({
    numeroCredito: input.numeroCredito,
    expectedDueDay: input.dueDay,
    mutate: (state) => {
      const application = {
        kind: "PHYSICAL" as const,
        proofId: null,
        amount: input.amount,
        paidOn: input.paidOn,
        onTime: input.paidOn <= state.dueDay,
        by: input.username,
        at: now
      };
      return applyPayment({ state, application, now });
    }
  });
}

/** "Actualizar monto" (spec-18, regla 5) sobre el pago que vio el panel, con quién lo cambió. */
export async function changeAmountDue(input: AmountDueChangeInput): Promise<CreditPaymentMutateOutcome> {
  const now = new Date();
  return mutateCreditPayment({
    numeroCredito: input.numeroCredito,
    expectedDueDay: input.dueDay,
    mutate: (state) => updateAmount({ state, amount: input.amount, by: input.username, now })
  });
}
