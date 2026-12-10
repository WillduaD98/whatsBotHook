// Reglas puras de la racha automática (spec-33), sin BD: qué efecto tiene en la racha cubrir un pago (+1 a tiempo o 1
// día hábil tarde; si no, o si ya tuvo el reinicio automático, la racha queda en 1), deshacer un pago que había contado
// (solo si es el último efecto del crédito: −1, o 0 si era un pago tarde que la reinició; si no, nada), el reinicio
// automático de un pago al empezar su tercer día hábil sin cubrir (nunca en un crédito liquidado, spec-42) y los
// efectos que faltan aplicar en el perfil. Cada efecto lleva una clave única: el perfil la guarda y no aplica dos veces
// la misma.
import { CREDIT_STREAK_AUTO_RESET_START_DAY } from "../shared/creditPayment.constants.js";
import { STREAK_AUTO_RESET_LATE_BUSINESS_DAYS, STREAK_MAX_LATE_BUSINESS_DAYS } from "../shared/limits.constants.js";
import type {
  CreditPaymentState,
  CreditPaymentStateInput,
  CreditStreakChange,
  CreditStreakEffect
} from "../types/creditPayment.types.js";
import type {
  PendingStreakEffect,
  PendingStreakEffectsInput,
  StreakCycle,
  StreakCycleInput,
  StreakUndoChangeInput,
  StreakUndoInput
} from "../types/creditStreak.types.js";
import type { CalendarDay, NowInput } from "../types/date.types.js";
import { countBusinessDaysAfter, nthBusinessDayBackInMexico, todayInMexico } from "../utils/fecha.js";

/** Cambios que cuentan un pago en la racha (y que deshacerlo revierte). */
const COUNTING_CHANGES: readonly CreditStreakChange[] = ["INCREMENT", "RESTART"];

/** Cambios que registran que un pago que había contado se deshizo. */
const UNDO_CHANGES: readonly CreditStreakChange[] = ["DECREMENT", "CANCEL", "KEEP"];

/**
 * Efectos que, si vinieron después de un pago, hacen que deshacerlo ya no mueva la racha (WD: "no debería de deshacer
 * un pago de la semana 1 en semanas posteriores").
 */
const LATER_EFFECT_CHANGES: readonly CreditStreakChange[] = ["INCREMENT", "RESTART", "RESET"];

/** Los efectos de un pago en la racha; los pagos guardados antes de spec-33 no tienen (lista vacía). */
export function streakEffectsOf<TCycle extends StreakCycle>(input: StreakCycleInput<TCycle>): CreditStreakEffect[] {
  return input.cycle.streakEffects ?? [];
}

/** El efecto que hoy cuenta el pago en la racha (+1 o 1), o `null` si nunca contó o si ya se deshizo. */
function countingEffectOf<TCycle extends StreakCycle>(input: StreakCycleInput<TCycle>): CreditStreakEffect | null {
  const history = streakEffectsOf(input).filter((effect) => COUNTING_CHANGES.includes(effect.change) || UNDO_CHANGES.includes(effect.change));
  const last = history.at(-1);
  return last && COUNTING_CHANGES.includes(last.change) ? last : null;
}

/** El pago ya tuvo el reinicio automático (`STREAK_AUTO_RESET_LATE_BUSINESS_DAYS` días hábiles sin cubrir). */
function hasAutomaticReset<TCycle extends StreakCycle>(input: StreakCycleInput<TCycle>): boolean {
  return streakEffectsOf(input).some((effect) => effect.change === "RESET");
}

/**
 * El efecto de cubrir el pago, con el día del último pago aplicado (el que lo completó): si ya tuvo el reinicio
 * automático, o se cubrió con más de `STREAK_MAX_LATE_BUSINESS_DAYS` días hábiles tarde (2 o más), la racha vuelve a
 * empezar con este pago (`RESTART`); si no, suma (`INCREMENT`).
 */
function coverChangeOf<TCycle extends StreakCycle>(input: StreakCycleInput<TCycle>): CreditStreakChange {
  const paidOn = input.cycle.applications.at(-1)?.paidOn ?? input.cycle.dueDay;
  const lateDays = countBusinessDaysAfter({ from: input.cycle.dueDay, to: paidOn, limit: STREAK_MAX_LATE_BUSINESS_DAYS + 1 });
  if (hasAutomaticReset(input) || lateDays > STREAK_MAX_LATE_BUSINESS_DAYS) return "RESTART";
  return "INCREMENT";
}

/**
 * Un pago que quedó cubierto con pagos cuenta en la racha (pendiente de aplicar en el perfil), una sola vez: si ya
 * cuenta, o no tiene pagos aplicados, queda igual. Su clave es el día del pago y el momento en que se aplicó el pago que
 * lo completó: si se deshace y se vuelve a cubrir con otro pago, cuenta otra vez (WD) con otra clave.
 */
export function countCoveredCycle<TCycle extends StreakCycle>(input: StreakCycleInput<TCycle>): TCycle {
  const { cycle } = input;
  const completing = cycle.applications.at(-1);
  if (!completing || countingEffectOf(input)) return cycle;
  const effect: CreditStreakEffect = {
    key: `${cycle.dueDay}:${completing.at.toISOString()}`,
    change: coverChangeOf(input),
    appliedAt: null
  };
  return { ...cycle, streakEffects: [...streakEffectsOf(input), effect] };
}

/**
 * Qué hace deshacer un pago que contaba: si después hubo otro efecto de racha en el crédito, nada (`KEEP`); si es el
 * último, un +1 resta 1 (`DECREMENT`) y un reinicio deja 0 (`CANCEL`).
 */
function undoChangeOf(input: StreakUndoChangeInput): CreditStreakChange {
  if (input.hadLaterEffect) return "KEEP";
  return input.counted.change === "RESTART" ? "CANCEL" : "DECREMENT";
}

/**
 * Un pago que contó en la racha y dejó de estar cubierto porque se deshizo un comprobante: uno cerrado, o el último de
 * un crédito liquidado (spec-42, que no tiene pagos posteriores). Solo si es el último efecto de racha del crédito se
 * revierte lo que hizo (WD): un +1 resta 1 (`DECREMENT`, sin bajar de 0) y un pago que reinició la racha la deja en 0
 * (`CANCEL`; WD: "se pasa a 0 si ya iba tarde"). Si después hubo un +1, un reinicio o un pago tarde en un pago
 * posterior, la racha no se mueve (`KEEP`, ya aplicado; WD: "no debería de deshacer un pago de la semana 1 en semanas
 * posteriores"). Si no contaba, queda igual.
 */
export function withStreakUndo<TCycle extends StreakCycle>(input: StreakUndoInput<TCycle>): TCycle {
  const { cycle, later, now } = input;
  const counted = countingEffectOf({ cycle });
  if (!counted) return cycle;
  const hadLaterEffect = later.some((laterCycle) => streakEffectsOf({ cycle: laterCycle }).some((effect) => LATER_EFFECT_CHANGES.includes(effect.change)));
  const change = undoChangeOf({ counted, hadLaterEffect });
  const undo: CreditStreakEffect = { key: `${counted.key}:undo`, change, appliedAt: change === "KEEP" ? now : null };
  return { ...cycle, streakEffects: [...streakEffectsOf({ cycle }), undo] };
}

/**
 * Corte del reinicio automático: los pagos que tocaban antes de este día ya llevan
 * `STREAK_AUTO_RESET_LATE_BUSINESS_DAYS` días hábiles sin cubrir. Es el día hábil número
 * `STREAK_AUTO_RESET_LATE_BUSINESS_DAYS` contando hacia atrás desde hoy (incluido). Es el corte de la consulta del barrido.
 */
export function autoResetCutoffDay(input: NowInput): CalendarDay {
  return nthBusinessDayBackInMexico({ day: todayInMexico(input), count: STREAK_AUTO_RESET_LATE_BUSINESS_DAYS });
}

/**
 * El reinicio automático del pago que toca (WD: "al tercer día hábil"): si su día es de la fecha de arranque en
 * adelante, ya empezó su día hábil número `STREAK_AUTO_RESET_LATE_BUSINESS_DAYS` sin cubrir y no lo tuvo, queda marcado
 * (`RESET`, pendiente de aplicar). `null` si no toca. El pago que toca solo está cubierto en un crédito liquidado
 * (spec-42), que ya no tiene pago por cubrir: tampoco se reinicia.
 */
export function markAutomaticReset(input: CreditPaymentStateInput): CreditPaymentState | null {
  const { state } = input;
  if (state.settledAt || state.dueDay < CREDIT_STREAK_AUTO_RESET_START_DAY || hasAutomaticReset({ cycle: state })) return null;
  if (state.dueDay >= autoResetCutoffDay(input)) return null;
  const reset: CreditStreakEffect = { key: `${state.dueDay}:reset`, change: "RESET", appliedAt: null };
  return { ...state, streakEffects: [...streakEffectsOf({ cycle: state }), reset] };
}

/** Los efectos que faltan aplicar en el perfil, en orden: primero los del historial (más viejos), luego el que toca. */
export function pendingStreakEffects(input: PendingStreakEffectsInput): PendingStreakEffect[] {
  const { state } = input;
  const closed = state.history.flatMap((cycle) => streakEffectsOf({ cycle }).map((effect) => ({ effect, inHistory: true })));
  const current = streakEffectsOf({ cycle: state }).map((effect) => ({ effect, inHistory: false }));
  return [...closed, ...current].filter((pending) => pending.effect.appliedAt === null);
}
