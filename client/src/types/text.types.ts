// Types de las funciones de texto y fecha del panel (client/src/lib/text.ts y chatDates.ts). Solo types (§25).

/** Entrada de `calendarDayParts`: el día (`YYYY-MM-DD`) y si las partes van cortas ("lun", "nov") o largas. */
export type CalendarDayPartsInput = {
  day: string;
  width: 'short' | 'long';
};

/** Las partes de un día en español: día de la semana, número del día y mes. */
export type CalendarDayParts = {
  weekday: string;
  day: string;
  month: string;
};

/** Entrada de una función que recibe un texto. */
export type TextInput = {
  text: string;
};

/** Entrada de `joinParts`: las partes de una línea corta, `null` las que no hay (spec-32). */
export type JoinPartsInput = {
  parts: readonly (string | null)[];
};

/** Entrada de una función que recibe una fecha ISO (la que manda el servidor). */
export type IsoDateInput = {
  date: string;
};

/** Entrada de `toLocalDayStamp`: la fecha a escribir como `YYYY-MM-DD`. */
export type DateValueInput = {
  date: Date;
};

/** Entrada de `isSameCalendarDay`: las dos fechas que se comparan. */
export type DatePairInput = {
  first: Date;
  second: Date;
};

/** Entrada de `isSameDay`: las dos fechas ISO que se comparan. */
export type IsoDatePairInput = {
  first: string;
  second: string;
};
