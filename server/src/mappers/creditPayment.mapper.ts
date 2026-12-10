// Transiciones puras de la cartera de un crédito (spec-18 B1), sin BD: aplicar un pago (primero al faltante de un pago
// cerrado, luego al que toca), cerrar el pago cuando lo aplicado alcanza lo que toca y abrir el siguiente (+7 con
// festivos), cargar el pago del CSV ("el CSV manda"), actualizar el monto y deshacer un comprobante rechazado. Al
// cubrir o deshacer un pago se anota su efecto en la racha (reglas en creditStreak.mapper, spec-33). El service las
// aplica con concurrencia optimista (§12); aquí no hay fechas de "ahora" que no lleguen por la entrada.
import type {
  ClosedApplicationInput,
  ClosedCreditPayment,
  CloseCycleInput,
  CreditAmountDueInput,
  CreditAmountUpdateInput,
  CreditPaymentApplication,
  CreditPaymentApplyInput,
  CreditPaymentCloseInput,
  CreditPaymentCycle,
  CreditPaymentShortfall,
  CreditPaymentState,
  CreditPaymentStateReadInput,
  CreditPendingInput,
  CreditProofRemovalInput,
  CsvPaymentApplyInput,
  DuePaymentDto,
  DuePaymentDtoInput,
  LinkedCreditNumberInput,
  OpenCycleInput,
  ProofCandidateNumbersInput,
  ProofAppliedInput,
  ProofCycleInput,
  ProofReviewStateInput,
  ShortfallAddInput,
  ShortfallCoverage
} from "../types/creditPayment.types.js";
import type { CalendarDay } from "../types/date.types.js";
import { nextWeeklyDueDay, todayInMexico } from "../utils/fecha.js";
import { round2 } from "../utils/money.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { countCoveredCycle, streakEffectsOf, withStreakUndo } from "./creditStreak.mapper.js";

/** Solo el estado de la cartera de un documento leído (sin `_id`, número, `revision` ni fechas de Mongoose). */
export function toCreditPaymentState(input: CreditPaymentStateReadInput): CreditPaymentState {
  const { payment } = input;
  return {
    scheduledDay: payment.scheduledDay,
    dueDay: payment.dueDay,
    originalAmount: payment.originalAmount,
    currentAmount: payment.currentAmount,
    amountUpdatedDay: payment.amountUpdatedDay,
    appliedTotal: payment.appliedTotal,
    applications: payment.applications,
    amountChanges: payment.amountChanges,
    streakEffects: streakEffectsOf({ cycle: payment }),
    history: payment.history,
    shortfall: payment.shortfall
  };
}

/**
 * Los créditos a los que se aplica un comprobante, en orden (spec-18): el número que mandó el cliente (solo dígitos) y
 * el del crédito de su teléfono (spec-16), sin vacíos ni repetidos.
 */
export function linkedCreditNumbers(input: LinkedCreditNumberInput): string[] {
  const fromProof = normalizeCreditNumber({ text: input.proofNumber ?? "" });
  return [...new Set([fromProof, input.phoneCreditNumber ?? ""].filter((number) => number !== ""))];
}

/**
 * Los créditos donde se busca la cartera de un comprobante, en orden (spec-18, spec-37): solo el que ya lo tiene
 * aplicado (así nunca queda contado en dos) o, si ninguno, sus créditos ligados; de ahí cuenta el primero con cartera.
 */
export function proofCandidateNumbers(input: ProofCandidateNumbersInput): readonly string[] {
  return input.owner ? [input.owner] : input.linkedNumbers;
}

/** El pago que toca para la línea de contexto al validar: su día, lo que toca y lo pendiente. */
export function toDuePaymentDto(input: DuePaymentDtoInput): DuePaymentDto {
  const { payment } = input;
  return { dueDay: payment.dueDay, amountDue: amountDueOf({ cycle: payment }), pending: pendingOf({ cycle: payment }) };
}

/** Lo que toca pagar: el monto actualizado si alguien lo cambió, si no el original. */
export function amountDueOf(input: CreditAmountDueInput): number {
  return input.cycle.currentAmount ?? input.cycle.originalAmount;
}

/** Lo que falta para cubrir el pago (nunca negativo). */
export function pendingOf(input: CreditPendingInput): number {
  return Math.max(0, round2(amountDueOf(input) - input.cycle.appliedTotal));
}

/** Un ciclo nuevo y vacío para ese día y monto. */
function openCycle(input: OpenCycleInput): CreditPaymentCycle {
  return {
    scheduledDay: input.scheduledDay,
    dueDay: input.dueDay,
    originalAmount: input.amount,
    currentAmount: null,
    amountUpdatedDay: null,
    appliedTotal: 0,
    applications: [],
    amountChanges: [],
    streakEffects: []
  };
}

/** El pago actual pasa al historial, cerrado ahora y por esa razón, con sus efectos en la racha. */
function toClosed(input: CloseCycleInput): ClosedCreditPayment {
  const { cycle } = input;
  return {
    dueDay: cycle.dueDay,
    originalAmount: cycle.originalAmount,
    currentAmount: cycle.currentAmount,
    appliedTotal: cycle.appliedTotal,
    applications: cycle.applications,
    amountChanges: cycle.amountChanges,
    streakEffects: streakEffectsOf({ cycle }),
    closedAt: input.closedAt,
    closedBy: input.closedBy
  };
}

/**
 * Si lo aplicado ya alcanza lo que toca, el pago se cierra (al historial) y se abre el siguiente: su día normal +7 (con
 * festivos) y el mismo monto original (regla 2). Si cubrirlo cuenta para la racha, se anota su efecto (spec-33). Si no
 * está cubierto, el estado queda igual.
 */
export function closeIfCovered(input: CreditPaymentCloseInput): CreditPaymentState {
  const { state, now } = input;
  if (pendingOf({ cycle: state }) > 0) return state;
  const next = nextWeeklyDueDay({ day: state.scheduledDay });
  const cycle = input.countsForStreak ? countCoveredCycle({ cycle: state }) : state;
  return {
    ...openCycle({ ...next, amount: state.originalAmount }),
    history: [...state.history, toClosed({ cycle, closedAt: now, closedBy: "PAYMENT" })],
    shortfall: state.shortfall
  };
}

/**
 * Abona un pago físico a un pago cerrado con faltante. Si con eso vuelve a quedar cubierto y lo había cerrado un pago,
 * cuenta otra vez en la racha con el día de este pago (spec-33, WD: "cuenta otra vez, con su fecha real").
 */
function addToClosed(input: ClosedApplicationInput): ClosedCreditPayment {
  const { closed, application } = input;
  const added: ClosedCreditPayment = {
    ...closed,
    appliedTotal: round2(closed.appliedTotal + application.amount),
    applications: [...closed.applications, application]
  };
  const recovered = pendingOf({ cycle: added }) === 0 && added.closedBy === "PAYMENT";
  return recovered ? countCoveredCycle({ cycle: added }) : added;
}

/** Lo que cubre un pago del faltante de un pago cerrado: cuánto se le abona allá y el faltante que queda. */
function coverShortfall(input: CreditPaymentApplyInput): ShortfallCoverage {
  const { state, application } = input;
  const shortfall = state.shortfall;
  if (!shortfall || application.kind !== "PHYSICAL") return { state, rest: application.amount };
  const used = Math.min(application.amount, shortfall.amount);
  const history = state.history.map((closed) =>
    closed.dueDay === shortfall.dueDay ? addToClosed({ closed, application: { ...application, amount: used } }) : closed
  );
  const left = round2(shortfall.amount - used);
  return { state: { ...state, history, shortfall: left > 0 ? { ...shortfall, amount: left } : null }, rest: round2(application.amount - used) };
}

/**
 * Aplica un pago: un "Pago físico" cubre primero el faltante de un pago cerrado (decisión 3) y el resto va al pago que
 * toca; un comprobante va directo al que toca. Si con eso queda cubierto, se cierra y se abre el siguiente.
 */
export function applyPayment(input: CreditPaymentApplyInput): CreditPaymentState {
  const covered = coverShortfall(input);
  if (covered.rest <= 0) return covered.state;
  const application: CreditPaymentApplication = { ...input.application, amount: covered.rest };
  const state: CreditPaymentState = {
    ...covered.state,
    appliedTotal: round2(covered.state.appliedTotal + covered.rest),
    applications: [...covered.state.applications, application]
  };
  return closeIfCovered({ state, now: input.now, countsForStreak: true });
}

/**
 * El CSV manda (regla 1 y decisión 1): con la misma fecha que el pago que toca, se conservan los pagos aplicados, se
 * pisa el monto original y el actualizado vuelve a `null` (si ya queda cubierto, se cierra, sin contar para la racha:
 * lo cubrió el CSV, spec-33). Con otra fecha, el pago que toca pasa al historial (`CSV`) y se abre uno nuevo con la
 * fecha y el monto del CSV, tal cual (sin correr por festivo). En los dos casos se quita el faltante de un pago cerrado.
 */
export function applyCsvPayment(input: CsvPaymentApplyInput): CreditPaymentState {
  const { state, payment, now } = input;
  const fresh = openCycle({ scheduledDay: payment.dueDay, dueDay: payment.dueDay, amount: payment.amount });
  if (!state) return { ...fresh, history: [], shortfall: null };
  if (state.dueDay !== payment.dueDay) {
    const history = [...state.history, toClosed({ cycle: state, closedAt: now, closedBy: "CSV" })];
    return { ...fresh, history, shortfall: null };
  }
  const same: CreditPaymentState = { ...state, originalAmount: payment.amount, currentAmount: null, amountUpdatedDay: null, shortfall: null };
  return closeIfCovered({ state: same, now, countsForStreak: false });
}

/**
 * "Actualizar monto" (regla 5): el monto nuevo queda como el que toca, con su cambio en el historial (quién, cuándo, de y
 * a) y el día de hoy, que quita el aviso por hoy. Si con lo ya aplicado queda cubierto, se cierra y cuenta para la
 * racha con el día del último pago aplicado (spec-33, D2).
 */
export function updateAmount(input: CreditAmountUpdateInput): CreditPaymentState {
  const { state, amount, by, now } = input;
  const change = { by, at: now, from: amountDueOf({ cycle: state }), to: amount };
  const updated: CreditPaymentState = {
    ...state,
    currentAmount: amount,
    amountUpdatedDay: todayInMexico({ now }),
    amountChanges: [...state.amountChanges, change]
  };
  return closeIfCovered({ state: updated, now, countsForStreak: true });
}

/** Quita el comprobante de un ciclo y resta su monto; `null` si no estaba en ese ciclo. */
function withoutProof<TCycle extends CreditPaymentCycle | ClosedCreditPayment>(input: ProofCycleInput<TCycle>): TCycle | null {
  const removed = input.cycle.applications.filter((application) => application.proofId === input.proofId);
  if (removed.length === 0) return null;
  const amount = removed.reduce((total, application) => total + application.amount, 0);
  const applications = input.cycle.applications.filter((application) => application.proofId !== input.proofId);
  return { ...input.cycle, applications, appliedTotal: round2(input.cycle.appliedTotal - amount) };
}

/** El faltante sumado: se acumula el monto y queda el día del pago más viejo. */
function addShortfall(input: ShortfallAddInput): CreditPaymentShortfall {
  const { current, added } = input;
  if (!current) return added;
  const dueDay = current.dueDay < added.dueDay ? current.dueDay : added.dueDay;
  return { dueDay, amount: round2(current.amount + added.amount) };
}

/**
 * Deshace un comprobante que pasó de validado a otro estado: si está en el pago que toca, se resta ahí. Si está en un
 * pago ya cerrado, se resta del historial sin reabrirlo ni mover fechas, y lo que ahora le falta se suma al faltante
 * (decisión 3); si por eso dejó de estar cubierto, se revierte su efecto en la racha (spec-33). `null` si ese
 * comprobante no estaba aplicado.
 */
export function removeProofPayment(input: CreditProofRemovalInput): CreditPaymentState | null {
  const { state, proofId, now } = input;
  const current = withoutProof({ cycle: state, proofId });
  if (current) return { ...state, ...current };
  const index = state.history.findIndex((closed) => closed.applications.some((application) => application.proofId === proofId));
  const closed = index >= 0 ? state.history[index] : undefined;
  const withoutIt = closed ? withoutProof({ cycle: closed, proofId }) : null;
  if (!closed || !withoutIt) return null;
  const reopened = pendingOf({ cycle: withoutIt }) > 0 ? withStreakUndo({ state, index, cycle: withoutIt, now }) : withoutIt;
  const history = state.history.map((entry, position) => (position === index ? reopened : entry));
  const missing = round2(pendingOf({ cycle: reopened }) - pendingOf({ cycle: closed }));
  const shortfall = missing > 0 ? addShortfall({ current: state.shortfall, added: { dueDay: closed.dueDay, amount: missing } }) : state.shortfall;
  return { ...state, history, shortfall };
}

/** El comprobante ya está aplicado, en el pago que toca o en uno cerrado. */
function isProofApplied(input: ProofAppliedInput): boolean {
  const { state, proofId } = input;
  const applications = [state.applications, ...state.history.map((closed) => closed.applications)].flat();
  return applications.some((application) => application.proofId === proofId);
}

/**
 * El día del pago al que se aplicó el comprobante (spec-19): el que toca si está ahí, o el de un pago cerrado; `null`
 * si no está aplicado en esta cartera.
 */
export function proofPaymentDay(input: ProofAppliedInput): CalendarDay | null {
  const { state, proofId } = input;
  const cycles: readonly (CreditPaymentCycle | ClosedCreditPayment)[] = [state, ...state.history];
  const cycle = cycles.find((candidate) => candidate.applications.some((application) => application.proofId === proofId));
  return cycle?.dueDay ?? null;
}

/**
 * La revisión de un comprobante en la cartera, en UNA sola escritura (spec-18, NO PASA B1): si antes estaba validado,
 * primero se quita; si queda validado, se aplica, salvo que ese comprobante ya esté aplicado (doble clic o dos
 * revisiones en desorden: no se suma dos veces). Validado → validado con otro monto = quitar + aplicar. `null` si no
 * hay nada que cambiar.
 */
export function reviewProofPayment(input: ProofReviewStateInput): CreditPaymentState | null {
  const { proofId, validated, now } = input;
  const removed = input.wasValidated ? removeProofPayment({ state: input.state, proofId, now }) : null;
  const state = removed ?? input.state;
  if (!validated || isProofApplied({ state, proofId })) return removed;
  const application: CreditPaymentApplication = {
    kind: "PROOF",
    proofId,
    amount: validated.amount,
    paidOn: validated.paidOn,
    onTime: validated.paidOn <= state.dueDay,
    by: validated.by,
    at: now
  };
  return applyPayment({ state, application, now });
}
