// Types de entrada de las funciones de fecha de `utils/fecha.ts` (zona del negocio, México), que usan varios dominios
// (renovación, prospectos, panel). Solo types (§2).

/** Día del calendario sin hora, "YYYY-MM-DD" (p. ej. el día de la visita que confirma el panel). */
export type CalendarDay = string;

/** Entrada de una función que depende del momento actual. */
export type NowInput = {
  now: Date;
};

/** Entrada de una función que trabaja sobre un día del calendario. */
export type CalendarDayInput = {
  day: CalendarDay;
};

/** Entrada de `momentBefore`: el momento actual y cuántos milisegundos antes. */
export type MomentBeforeInput = NowInput & {
  ms: number;
};

/** Entrada de `isBeforeTodayInMexico`: el día que se revisa y el momento actual. */
export type CalendarDayNowInput = CalendarDayInput & NowInput;

/** Entrada del corrimiento de un día: el día y cuántos días moverlo (negativo = antes). */
export type CalendarDayShiftInput = CalendarDayInput & {
  days: number;
};

/** Entrada de `daysBetween`: el día de inicio y el día de fin. */
export type CalendarDayRangeInput = {
  from: CalendarDay;
  to: CalendarDay;
};

/**
 * Entrada de `countBusinessDaysAfter`: los días hábiles después de `from` y hasta `to` (incluido), contando solo hasta
 * `limit` (a quien llama no le importa pasar de ahí, y así no recorre años de días).
 */
export type BusinessDaysAfterInput = CalendarDayRangeInput & {
  limit: number;
};

/** Entrada de `nthBusinessDayBackInMexico`: el día desde el que se cuenta hacia atrás (incluido) y cuántos hábiles. */
export type BusinessDayBackInput = CalendarDayInput & {
  count: number;
};

/**
 * El siguiente pago semanal (spec-18): `scheduledDay` es su día normal (la cadencia, +7) y `dueDay` el día en que toca,
 * corrido al siguiente día hábil si el normal cae en festivo.
 */
export type WeeklyDueDays = {
  scheduledDay: CalendarDay;
  dueDay: CalendarDay;
};
