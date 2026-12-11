// Helpers genéricos de fechas en la zona horaria del negocio (centro de México), sobre date-fns + @date-fns/tz (WD,
// spec-12): el día de hoy y de mañana, el día escrito en español, si un día es hábil y el siguiente día hábil. Día no
// hábil = sábado, domingo o festivo oficial o bancario de México (date-holidays, tipos "public" y "bank"). Además, el
// momento que fue cierto tiempo antes (cortes por antigüedad) y los días hábiles entre dos días (racha, spec-33). Y
// la hora de México de un momento y un momento a cierta hora de México (horario de los recordatorios, spec-53).
// Calendario único (spec-50): los festivos oficiales del año y los cambios a mano de WD (utils/calendarOverrides.ts).
import { tz } from "@date-fns/tz";
import {
  addDays,
  differenceInCalendarDays,
  format,
  isBefore,
  isValid,
  getHours,
  getMinutes,
  isWeekend,
  parse,
  parseISO,
  set,
  startOfDay,
  startOfWeek,
  subMilliseconds
} from "date-fns";
import { es } from "date-fns/locale/es";
import Holidays from "date-holidays";
import { WEEKLY_PAYMENT_INTERVAL_DAYS } from "../shared/limits.constants.js";
import type { CalendarYearInput, OfficialHoliday } from "../types/calendar.types.js";
import type {
  BusinessDayBackInput,
  BusinessDaysAfterInput,
  BusinessDaysBeforeInput,
  BusinessDaysRangeInput,
  CalendarDay,
  CalendarDayInput,
  CalendarDayNowInput,
  CalendarDayRangeInput,
  CalendarDayShiftInput,
  MinuteOfDayInput,
  MomentBeforeInput,
  MomentInput,
  NowInput,
  WeeklyDueDays
} from "../types/date.types.js";
import type { TextInput } from "../types/text.types.js";
import { isAddedNonWorkingDay, isRemovedHoliday } from "./calendarOverrides.js";

/** Zona horaria del negocio. También la usan los pipelines que agrupan por día de México (`$dateToString`). */
export const MEXICO_TIME_ZONE = "America/Mexico_City";

/** Contexto de date-fns: toda cuenta y todo formato se hacen en la hora de México, sin importar la zona del server. */
const IN_MEXICO = tz(MEXICO_TIME_ZONE);

/** Formato de `CalendarDay`. */
const CALENDAR_DAY_FORMAT = "yyyy-MM-dd";

/** Día en español para el cliente: "jueves 10 de diciembre". */
const SPANISH_DAY_FORMAT = "EEEE d 'de' MMMM";

/** Día corto en español, igual que en el panel: "lun 7 dic" (spec-19). */
const SHORT_WEEK_DAY_FORMAT = "EEE d MMM";

/**
 * Formatos de fecha mexicana que acepta el CSV de créditos (spec-18): día primero, con o sin cero a la izquierda en
 * día y mes, y año de 4 o de 2 dígitos. Se prueban en orden; vale el que al escribirse de vuelta da el mismo texto.
 */
const MEXICAN_DAY_FORMATS: readonly string[] = [
  "dd/MM/yyyy",
  "d/MM/yyyy",
  "dd/M/yyyy",
  "d/M/yyyy",
  "dd/MM/yy",
  "d/MM/yy",
  "dd/M/yy",
  "d/M/yy"
];

/** Fecha de referencia de date-fns para leer años de 2 dígitos ("26" → 2026) y la hora de una fecha sin hora. */
const MEXICAN_DAY_REFERENCE = new Date(2000, 0, 1, 12);

/** Festivos de México (los datos se actualizan con la versión de date-holidays). */
const MEXICO_HOLIDAYS = new Holidays("MX");

/** Tipos de festivo que hacen no hábil un día: oficiales (LFT art. 74) y bancarios (WD, spec-12). */
const NON_WORKING_HOLIDAY_TYPES: readonly string[] = ["public", "bank"];

/** El día del calendario como fecha a las 00:00 de México (nunca como medianoche UTC). */
function toMexicoDate(input: CalendarDayInput): Date {
  return parseISO(input.day, { in: IN_MEXICO });
}

/**
 * Los festivos oficiales (LFT art. 74, `LEY`) y bancarios (`BANCARIO`) de México de un año, en el orden de
 * date-holidays (por fecha) y sin repetir día, sin los cambios a mano de WD (spec-50: la lista del panel los marca
 * aparte).
 */
export function officialHolidaysOfYear(input: CalendarYearInput): OfficialHoliday[] {
  const holidays = MEXICO_HOLIDAYS.getHolidays(input.year).filter((holiday) => NON_WORKING_HOLIDAY_TYPES.includes(holiday.type));
  const byDay = new Map<CalendarDay, OfficialHoliday>();
  for (const holiday of holidays) {
    const day = holiday.date.split(" ")[0] ?? holiday.date;
    if (!byDay.has(day)) byDay.set(day, { day, name: holiday.name, source: holiday.type === "public" ? "LEY" : "BANCARIO" });
  }
  return [...byDay.values()];
}

/** El año del día en el calendario de México ("2026-12-11" → 2026). */
export function yearOfDayInMexico(input: CalendarDayInput): number {
  return toMexicoDate(input).getFullYear();
}

/** El día es festivo oficial o bancario de México, sin contar los cambios a mano de WD. */
export function isOfficialHolidayInMexico(input: CalendarDayInput): boolean {
  return officialHolidaysOfYear({ year: yearOfDayInMexico(input) }).some((holiday) => holiday.day === input.day);
}

/** El día cae en sábado o domingo (en el calendario de México). */
export function isWeekendInMexico(input: CalendarDayInput): boolean {
  return isWeekend(toMexicoDate(input), { in: IN_MEXICO });
}

/**
 * El día no se trabaja por festivo: oficial o bancario que WD no quitó, o un día que WD agregó (calendario único,
 * spec-50: lo usan la racha, los vencimientos y los recordatorios).
 */
function isMexicoHoliday(input: CalendarDayInput): boolean {
  return (isOfficialHolidayInMexico(input) && !isRemovedHoliday(input)) || isAddedNonWorkingDay(input);
}

/** Día de hoy en México ("YYYY-MM-DD"). */
export function todayInMexico(input: NowInput): CalendarDay {
  return format(input.now, CALENDAR_DAY_FORMAT, { in: IN_MEXICO });
}

/** Día siguiente en México ("YYYY-MM-DD"). */
export function tomorrowInMexico(input: NowInput): CalendarDay {
  return format(addDays(input.now, 1, { in: IN_MEXICO }), CALENDAR_DAY_FORMAT, { in: IN_MEXICO });
}

/** El día escrito en español para el cliente: "2026-12-10" → "jueves 10 de diciembre" (spec-12: C2). */
export function formatSpanishDay(input: CalendarDayInput): string {
  return format(toMexicoDate(input), SPANISH_DAY_FORMAT, { locale: es, in: IN_MEXICO });
}

/** El día corto para el cliente: "2026-12-07" → "lun 7 dic" (comprobante rechazado, spec-19). */
export function formatShortWeekDay(input: CalendarDayInput): string {
  return format(toMexicoDate(input), SHORT_WEEK_DAY_FORMAT, { locale: es, in: IN_MEXICO });
}

/** El día es hábil en México: ni sábado, ni domingo, ni festivo oficial o bancario. */
export function isBusinessDayInMexico(input: CalendarDayInput): boolean {
  return !isWeekendInMexico(input) && !isMexicoHoliday(input);
}

/**
 * Siguiente día hábil en México después de hoy; hoy nunca cuenta, sea hábil o no (vie 4/12 → lun 7/12; spec-12:
 * C1-finde).
 */
export function nextBusinessDayInMexico(input: NowInput): CalendarDay {
  let day = tomorrowInMexico(input);
  while (!isBusinessDayInMexico({ day })) {
    day = format(addDays(toMexicoDate({ day }), 1, { in: IN_MEXICO }), CALENDAR_DAY_FORMAT, { in: IN_MEXICO });
  }
  return day;
}

/** El día ya pasó en México (es anterior a hoy). Hoy no cuenta como pasado (spec-12: "de hoy en adelante"). */
export function isBeforeTodayInMexico(input: CalendarDayNowInput): boolean {
  return isBefore(toMexicoDate(input), startOfDay(input.now, { in: IN_MEXICO }));
}

/** El momento que fue `ms` milisegundos antes de `now` (p. ej. el corte de "más de 24 horas"). No depende de la zona. */
export function momentBefore(input: MomentBeforeInput): Date {
  return subMilliseconds(input.now, input.ms);
}

/** El lunes de la semana del día, en México (spec-23: las semanas del reporte empiezan en lunes). */
export function mondayOfWeekInMexico(input: CalendarDayInput): CalendarDay {
  const monday = startOfWeek(toMexicoDate(input), { weekStartsOn: 1, in: IN_MEXICO });
  return format(monday, CALENDAR_DAY_FORMAT, { in: IN_MEXICO });
}

/**
 * El inicio (00:00 de México) de un día escrito "YYYY-MM-DD", o `null` si no es un día válido ("2026-02-30",
 * "8/12/2026"): vale solo si al escribirse de vuelta da el mismo texto.
 */
export function startOfCalendarDayInMexico(input: CalendarDayInput): Date | null {
  const start = toMexicoDate(input);
  if (!isValid(start)) return null;
  return format(start, CALENDAR_DAY_FORMAT, { in: IN_MEXICO }) === input.day ? start : null;
}

/** El día `days` días después (negativo = antes), en el calendario de México. */
export function shiftDay(input: CalendarDayShiftInput): CalendarDay {
  return format(addDays(toMexicoDate(input), input.days, { in: IN_MEXICO }), CALENDAR_DAY_FORMAT, { in: IN_MEXICO });
}

/**
 * Lee una fecha escrita a la mexicana, siempre día primero, con año de 4 o de 2 dígitos y día o mes de 1 o 2 dígitos
 * ("02/09/2026", "7/12/26" → 2026). `null` si no es una fecha real en ese formato ("31/02/2026", "2026-12-07").
 */
export function parseMexicanDay(input: TextInput): CalendarDay | null {
  const text = input.text.trim();
  for (const pattern of MEXICAN_DAY_FORMATS) {
    const date = parse(text, pattern, MEXICAN_DAY_REFERENCE);
    if (isValid(date) && format(date, pattern) === text) return format(date, CALENDAR_DAY_FORMAT);
  }
  return null;
}

/**
 * El siguiente pago semanal (spec-18): su día normal es 7 días después del día normal anterior (no del corrido), y si
 * cae en un día no hábil por festivo pasa al siguiente día hábil (`isBusinessDayInMexico`, spec-12). Un fin de semana
 * que no es festivo no se corre: si alguien paga los sábados, sigue pagando los sábados.
 */
export function nextWeeklyDueDay(input: CalendarDayInput): WeeklyDueDays {
  const scheduledDay = shiftDay({ day: input.day, days: WEEKLY_PAYMENT_INTERVAL_DAYS });
  let dueDay = scheduledDay;
  while (isMexicoHoliday({ day: dueDay }) || (dueDay !== scheduledDay && !isBusinessDayInMexico({ day: dueDay }))) {
    dueDay = shiftDay({ day: dueDay, days: 1 });
  }
  return { scheduledDay, dueDay };
}

/**
 * Días hábiles de México después de `from` y hasta `to` incluido (spec-33: "días hábiles tarde"), sin pasar de `limit`.
 * Vie 13/03/2026 → mar 17/03/2026 = 1 (el lunes 16 es festivo). `to` igual o antes de `from` da 0.
 */
export function countBusinessDaysAfter(input: BusinessDaysAfterInput): number {
  return countBusinessDaysIn({ first: shiftDay({ day: input.from, days: 1 }), last: input.to, limit: input.limit });
}

/**
 * Días hábiles de México desde `from` incluido hasta antes de `to`, sin pasar de `limit` (spec-50: cuántos días
 * hábiles faltan para el pago). Pago el viernes: desde el miércoles = 2, desde el jueves = 1. `to` igual o antes de
 * `from` da 0.
 */
export function countBusinessDaysBefore(input: BusinessDaysBeforeInput): number {
  return countBusinessDaysIn({ first: input.from, last: shiftDay({ day: input.to, days: -1 }), limit: input.limit });
}

/** Días hábiles de México de `first` a `last`, los dos incluidos, hasta `limit` (`last` antes de `first` da 0). */
function countBusinessDaysIn(input: BusinessDaysRangeInput): number {
  let count = 0;
  let day = input.first;
  while (day <= input.last && count < input.limit) {
    if (isBusinessDayInMexico({ day })) count++;
    day = shiftDay({ day, days: 1 });
  }
  return count;
}

/**
 * El día hábil número `count` contando hacia atrás desde `day` (incluido si es hábil): con count 1 y un sábado, el
 * viernes; con count 2 y un miércoles hábil, el martes (spec-33: corte del reinicio automático).
 */
export function nthBusinessDayBackInMexico(input: BusinessDayBackInput): CalendarDay {
  let day = input.day;
  let found = isBusinessDayInMexico({ day }) ? 1 : 0;
  while (found < input.count) {
    day = shiftDay({ day, days: -1 });
    if (isBusinessDayInMexico({ day })) found++;
  }
  return day;
}

/** Días de calendario de `from` a `to` (07/12 → 08/12 = 1; el mismo día = 0; `to` antes de `from` da negativo). */
export function daysBetween(input: CalendarDayRangeInput): number {
  return differenceInCalendarDays(toMexicoDate({ day: input.to }), toMexicoDate({ day: input.from }));
}

/** El minuto del día en hora de México (0 a 1439) de un momento: 20:30 → 1230, sin importar la zona del server. */
export function minuteOfDayInMexico(input: MomentInput): number {
  return getHours(input.moment, { in: IN_MEXICO }) * 60 + getMinutes(input.moment, { in: IN_MEXICO });
}

/**
 * El momento a ese minuto del día (hora de México) en el día del calendario de México del momento dado, corrido
 * `dayOffset` días (spec-53: "mañana a las 8 a.m.", "hoy a las 8:30 p.m."). Segundos y milisegundos en cero.
 */
export function atMinuteOfDayInMexico(input: MinuteOfDayInput): Date {
  const { moment, dayOffset, minuteOfDay } = input;
  const day = addDays(moment, dayOffset, { in: IN_MEXICO });
  const time = { hours: Math.floor(minuteOfDay / 60), minutes: minuteOfDay % 60, seconds: 0, milliseconds: 0 };
  return new Date(set(day, time, { in: IN_MEXICO }).getTime());
}
