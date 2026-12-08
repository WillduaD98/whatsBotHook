// Helpers genéricos de fechas en la zona horaria del negocio (centro de México), sobre date-fns + @date-fns/tz (WD,
// spec-12): el día de hoy y de mañana, el día escrito en español, si un día es hábil y el siguiente día hábil. Día no
// hábil = sábado, domingo o festivo oficial o bancario de México (date-holidays, tipos "public" y "bank"). Además, el
// momento que fue cierto tiempo antes (cortes por antigüedad).
import { tz } from "@date-fns/tz";
import { addDays, format, isBefore, isWeekend, parseISO, startOfDay, subMilliseconds } from "date-fns";
import { es } from "date-fns/locale/es";
import Holidays from "date-holidays";
import type { CalendarDay, CalendarDayInput, CalendarDayNowInput, MomentBeforeInput, NowInput } from "../shared/date.types.js";

/** Zona horaria del negocio. */
const MEXICO_TIME_ZONE = "America/Mexico_City";

/** Contexto de date-fns: toda cuenta y todo formato se hacen en la hora de México, sin importar la zona del server. */
const IN_MEXICO = tz(MEXICO_TIME_ZONE);

/** Formato de `CalendarDay`. */
const CALENDAR_DAY_FORMAT = "yyyy-MM-dd";

/** Día en español para el cliente: "jueves 10 de diciembre". */
const SPANISH_DAY_FORMAT = "EEEE d 'de' MMMM";

/** Festivos de México (los datos se actualizan con la versión de date-holidays). */
const MEXICO_HOLIDAYS = new Holidays("MX");

/** Tipos de festivo que hacen no hábil un día: oficiales (LFT art. 74) y bancarios (WD, spec-12). */
const NON_WORKING_HOLIDAY_TYPES: readonly string[] = ["public", "bank"];

/** El día del calendario como fecha a las 00:00 de México (nunca como medianoche UTC). */
function toMexicoDate(input: CalendarDayInput): Date {
  return parseISO(input.day, { in: IN_MEXICO });
}

/** El día cae en un festivo oficial o bancario de México. */
function isMexicoHoliday(input: CalendarDayInput): boolean {
  const year = toMexicoDate(input).getFullYear();
  return MEXICO_HOLIDAYS.getHolidays(year).some(
    (holiday) => holiday.date.startsWith(input.day) && NON_WORKING_HOLIDAY_TYPES.includes(holiday.type)
  );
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

/** El día es hábil en México: ni sábado, ni domingo, ni festivo oficial o bancario. */
export function isBusinessDayInMexico(input: CalendarDayInput): boolean {
  return !isWeekend(toMexicoDate(input), { in: IN_MEXICO }) && !isMexicoHoliday(input);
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
