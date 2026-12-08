// Types de entrada de las funciones de fecha de `utils/fecha.ts` (zona del negocio, México). Las usan varios dominios
// (renovación, prospectos, panel), por eso viven en `shared/` (§2). Solo types.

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
