// Escrituras de la cartera del producto semanal (`CreditPayment`, spec-18 B1): el pago de cada fila del CSV (con su
// avance, spec-42), los comprobantes que se validan o se deshacen en el panel, el "Pago físico" y "Actualizar monto".
// Cada escritura lee el documento, calcula el estado nuevo con las transiciones puras (creditPayment.mapper) y lo
// guarda, con su avance derivado, solo si nadie lo cambió entretanto (`revision`, concurrencia optimista, §12); si
// alguien lo cambió, vuelve a leer y recalcula.
import {
  applyCsvRow,
  applyPayment,
  firstLinkedPayment,
  linkedCreditNumbers,
  proofCandidateNumbers,
  proofPaymentDay,
  reviewProofPayment,
  toCreditPaymentState,
  toDuePaymentDto,
  updateAmount
} from "../mappers/creditPayment.mapper.js";
import { paymentProgressOf } from "../mappers/creditProgress.mapper.js";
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
  CreditPaymentNotedMutateInput,
  CreditPaymentNotedOutcome,
  CreditPaymentStateOnlyInput,
  CsvPaymentsWriteInput,
  CsvPaymentWriteInput,
  CsvRowNote,
  DuePaymentDto,
  DuePaymentsInput,
  LinkedDuePaymentLean,
  LinkedProofMutationInput,
  LinkedSettledPaymentLean,
  PhysicalPaymentInput,
  ProofOwnerLean,
  ProofOwnerLookupInput,
  ProofPaymentDayInput,
  ProofReviewPortfolioInput,
  ProofTargetInput
} from "../types/creditPayment.types.js";
import type { CsvPaymentsWriteResult } from "../types/credit.types.js";
import type { CalendarDay } from "../types/date.types.js";
import { todayInMexico } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { proofOwnerFilter } from "./creditPaymentFilters.js";
import { applyPendingStreakEffectsSafely } from "./creditStreak.service.js";

const log = createLogger("creditPayment");

/** El pago de un crédito por su número, o `null` si aún no tiene cartera. */
async function readCreditPayment(input: CreditPaymentLookupInput): Promise<CreditPaymentLean | null> {
  return CreditPayment.findOne({ numeroCredito: input.numeroCredito }).lean<CreditPaymentLean>();
}

/** Lo que se guarda de un estado: el estado y su avance derivado (spec-42, P2), en la misma escritura. */
function withProgress(input: CreditPaymentStateOnlyInput) {
  return { ...input.state, progress: paymentProgressOf(input) };
}

/**
 * Cambia la cartera de un crédito sin pisar otra escritura: lee, calcula y guarda solo si `revision` sigue igual; si
 * cambió, repite hasta `CREDIT_PAYMENT_WRITE_ATTEMPTS` veces y después falla (500, falla nuestra). Si el panel mandó el
 * día que vio y el pago ya es otro, no escribe (`DUE_DAY_CHANGED`); si la escritura no acepta un crédito liquidado y lo
 * está, tampoco (`SETTLED`, spec-42). Un cambio sin estado nuevo (`null`) no escribe y devuelve `UNCHANGED` con el
 * documento tal cual (spec-41). La nota del cambio (P4) sale con `SAVED` o `UNCHANGED`. Ya guardada, aplica en el
 * perfil del piloto los efectos de racha pendientes (spec-33; nunca falla por eso).
 */
export async function mutateCreditPaymentNoted<TNote>(input: CreditPaymentNotedMutateInput<TNote>): Promise<CreditPaymentNotedOutcome<TNote>> {
  for (let attempt = 0; attempt < CREDIT_PAYMENT_WRITE_ATTEMPTS; attempt++) {
    const current = await readCreditPayment(input);
    if (!current) return { kind: "NOT_FOUND" };
    if (input.expectedDueDay && current.dueDay !== input.expectedDueDay) return { kind: "DUE_DAY_CHANGED" };
    if (input.rejectSettled && current.settledAt) return { kind: "SETTLED" };
    const { next, note } = input.mutate(toCreditPaymentState({ payment: current }));
    if (!next) return { kind: "UNCHANGED", payment: current, note };
    const saved = await CreditPayment.findOneAndUpdate(
      { _id: current._id, revision: current.revision },
      { $set: withProgress({ state: next }), $inc: { revision: 1 } },
      { returnDocument: "after" }
    ).lean<CreditPaymentLean>();
    if (!saved) continue;
    await applyPendingStreakEffectsSafely({ payment: saved });
    return { kind: "SAVED", payment: saved, note };
  }
  throw new Error("La cartera del crédito cambió en cada intento de escritura");
}

/** `mutateCreditPaymentNoted` con un cambio que no lleva nota (el atajo de siempre). */
export async function mutateCreditPayment(input: CreditPaymentMutateInput): Promise<CreditPaymentMutateOutcome> {
  const { mutate, ...rest } = input;
  return mutateCreditPaymentNoted({ ...rest, mutate: (state) => ({ next: mutate(state), note: null }) });
}

/**
 * El pago y el avance de una fila del CSV (`applyCsvRow`): sobre la cartera que ya tenía el crédito, o una nueva si no
 * tenía (spec-18, regla 1). Devuelve lo que decidió para el reporte: si conservó el pago ya cubierto (spec-41) o el
 * avance (spec-42, borde 3), sobre el mismo documento que se escribió o se leyó.
 */
async function writeCsvPayment(input: CsvPaymentWriteInput): Promise<CsvRowNote> {
  const { payment, now } = input;
  const { progress } = payment;
  const outcome = await mutateCreditPaymentNoted({
    numeroCredito: payment.numeroCredito,
    mutate: (state) => applyCsvRow({ state, payment, progress, now })
  });
  if (outcome.kind === "SAVED" || outcome.kind === "UNCHANGED") return outcome.note;
  const created = applyCsvRow({ state: null, payment, progress, now });
  try {
    if (created.next) await CreditPayment.create({ numeroCredito: payment.numeroCredito, ...withProgress({ state: created.next }) });
    return created.note;
  } catch (error) {
    if (!isDuplicateKeyError({ error })) throw error;
    return writeCsvPayment(input);
  }
}

/**
 * Escribe la fecha, el monto y el avance de cada fila válida del CSV ("el CSV manda", salvo un pago ya cubierto,
 * spec-41, o menos pagos realizados de los que lleva el sistema, spec-42), en paralelo (cada una es otro crédito). Una
 * fila que no se pudo escribir no detiene la carga: regresa en los errores del reporte con su fila. También cuenta los
 * créditos que conservaron su pago y los que conservaron su avance.
 */
export async function writeCsvPayments(input: CsvPaymentsWriteInput): Promise<CsvPaymentsWriteResult> {
  const now = new Date();
  const results = await Promise.allSettled(input.payments.map((payment) => writeCsvPayment({ payment, now })));
  const failed = input.payments.filter((_payment, index) => results[index]?.status === "rejected");
  if (failed.length > 0) log.warn("Pagos del CSV que no se pudieron escribir", { count: failed.length });
  const notes = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  return {
    errores: failed.map((payment) => ({ fila: payment.fila, motivo: CREDIT_PAYMENT_REASONS.writeFailed })),
    keptCoveredPayments: notes.filter((note) => note.keptCoveredPayment).length,
    keptProgress: notes.filter((note) => note.keptProgress).length
  };
}

/**
 * Aplica el cambio al primer crédito ligado que tenga cartera y devuelve cómo quedó (o `null` si ninguno tiene). Un
 * cambio que no tenía nada que escribir (`UNCHANGED`) cuenta como aplicado en ese crédito, igual que antes de spec-41.
 */
async function mutateFirstLinked(input: LinkedProofMutationInput): Promise<CreditPaymentLean | null> {
  for (const numeroCredito of input.numbers) {
    const outcome = await mutateCreditPayment({ numeroCredito, mutate: input.mutate });
    if (outcome.kind === "SAVED" || outcome.kind === "UNCHANGED") return outcome.payment;
  }
  return null;
}

/**
 * El crédito que ya tiene aplicado ese comprobante (en el pago que toca o en uno cerrado), o `null` si ninguno. Puede
 * no ser el primero ligado con cartera: el número del comprobante pudo tener cartera después de aplicarse al del
 * teléfono (bug de Tests, ronda 2).
 */
async function findProofOwner(input: ProofOwnerLookupInput): Promise<string | null> {
  const owner = await CreditPayment.findOne(proofOwnerFilter({ proofIds: [input.proofId] }), { numeroCredito: 1 }).lean<ProofOwnerLean>();
  return owner?.numeroCredito ?? null;
}

/**
 * Los créditos donde se aplica un comprobante, en orden (spec-18): el que ya lo tiene aplicado o, si ninguno, sus
 * créditos ligados; de ahí cuenta el primero con cartera. La misma regla para aplicarlo y para el 409 de spec-42.
 */
async function proofTargetNumbers(input: ProofTargetInput): Promise<readonly string[]> {
  const owner = await findProofOwner({ proofId: input.proof._id.toString() });
  const { phoneCreditNumber, translations } = input;
  const linkedNumbers = linkedCreditNumbers({ proofNumber: input.proof.numeroCredito, phoneCreditNumber, translations });
  return proofCandidateNumbers({ owner, linkedNumbers });
}

/**
 * El crédito al que se aplicaría el comprobante ya está liquidado (spec-42, P6): validarlo da 409 y no se guarda. Se
 * lee antes de guardar la revisión y no es atómico con ella: si se liquida entretanto, rige la decisión 6 de spec-18
 * (el comprobante queda validado y la cartera no lo aplica, con log). `false` si ningún crédito ligado tiene cartera.
 */
export async function isProofTargetSettled(input: ProofTargetInput): Promise<boolean> {
  const numbers = await proofTargetNumbers(input);
  const payments = await CreditPayment.find({ numeroCredito: { $in: [...numbers] } }, { numeroCredito: 1, settledAt: 1 }).lean<
    LinkedSettledPaymentLean[]
  >();
  return Boolean(firstLinkedPayment({ numbers, payments })?.settledAt);
}

/**
 * El día del pago al que era un comprobante que se rechaza (spec-19): el del pago donde está aplicado, o el que toca
 * del primer crédito ligado con cartera; `null` si ninguno. Un error de lectura sube: quien la llama decide (el
 * rechazo la protege para no fallar la revisión).
 */
export async function findProofPaymentDay(input: ProofPaymentDayInput): Promise<CalendarDay | null> {
  const proofId = input.proof._id.toString();
  const owner = await CreditPayment.findOne(proofOwnerFilter({ proofIds: [proofId] })).lean<CreditPaymentLean>();
  if (owner) return proofPaymentDay({ state: toCreditPaymentState({ payment: owner }), proofId });
  const { phoneCreditNumber, translations } = input;
  const numbers = linkedCreditNumbers({ proofNumber: input.proof.numeroCredito, phoneCreditNumber, translations });
  const payments = await CreditPayment.find({ numeroCredito: { $in: numbers } }, { numeroCredito: 1, dueDay: 1 }).lean<LinkedDuePaymentLean[]>();
  return firstLinkedPayment({ numbers, payments })?.dueDay ?? null;
}

/**
 * Lleva a la cartera la revisión de un comprobante (spec-18) en UNA sola escritura condicionada por `revision`
 * (`reviewProofPayment`): si antes estaba validado, se deshace lo que aplicó; si ahora quedó validado, se aplica su
 * monto al pago que toca, con el día en que llegó, y un comprobante ya aplicado no se suma dos veces (doble clic o
 * revisiones en desorden). Si algún crédito ya lo tiene aplicado, todo pasa en ese crédito (nunca queda contado en
 * dos); si no, en el primero ligado con cartera. Nunca hace fallar la revisión: el comprobante ya quedó guardado
 * (decisión 6). Un validado que no se aplicó porque el crédito se liquidó entretanto (spec-42) se loguea.
 */
export async function applyProofReviewSafely(input: ProofReviewPortfolioInput): Promise<void> {
  const proofId = input.proof._id.toString();
  try {
    const numbers = await proofTargetNumbers(input);
    const { now, username, validatedAmount } = input;
    const wasValidated = input.proof.status === PAYMENT_PROOF_STATUS.VALIDADO;
    const validated =
      validatedAmount === null ? null : { amount: validatedAmount, paidOn: todayInMexico({ now: input.proof.createdAt }), by: username };
    if (!wasValidated && !validated) return;
    const saved = await mutateFirstLinked({
      numbers,
      mutate: (state) => reviewProofPayment({ state, proofId, wasValidated, validated, now })
    });
    if (!saved) log.info("Comprobante sin crédito ligado; no se aplica a la cartera", { proofId });
    const notApplied = saved && validated && proofPaymentDay({ state: toCreditPaymentState({ payment: saved }), proofId }) === null;
    if (notApplied) log.warn("Comprobante validado sobre un crédito liquidado; no se aplica a la cartera", { proofId });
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

/**
 * "Pago físico" (spec-18): se aplica al pago que vio el panel (primero a un faltante, si hay), con quién lo registró.
 * Un crédito liquidado no recibe pagos (spec-42: `SETTLED`).
 */
export async function registerPhysicalPayment(input: PhysicalPaymentInput): Promise<CreditPaymentMutateOutcome> {
  const now = new Date();
  return mutateCreditPayment({
    numeroCredito: input.numeroCredito,
    expectedDueDay: input.dueDay,
    rejectSettled: true,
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

/**
 * "Actualizar monto" (spec-18, regla 5) sobre el pago que vio el panel, con quién lo cambió. Un crédito liquidado no
 * tiene pago que cambiar (spec-42: `SETTLED`).
 */
export async function changeAmountDue(input: AmountDueChangeInput): Promise<CreditPaymentMutateOutcome> {
  const now = new Date();
  return mutateCreditPayment({
    numeroCredito: input.numeroCredito,
    expectedDueDay: input.dueDay,
    rejectSettled: true,
    mutate: (state) => updateAmount({ state, amount: input.amount, by: input.username, now })
  });
}
