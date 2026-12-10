// Fechas de los chats en el panel (lista de chats e historial): movidas tal cual de Sidebar.tsx,
// components/chat/messageUtils.ts y ChatWindow.tsx, con entrada `*Input` y sin lógica nueva (spec-08, WD B2). También
// el sello `YYYY-MM-DD` que comparten Estadísticas y los nombres de descarga (spec-12), y la fecha y hora completas de
// los historiales y registros del panel (spec-35).
import type { CalendarDayInput } from '../types/portfolio.types';
import type { DatePairInput, DateValueInput, IsoDateInput, IsoDatePairInput } from '../types/text.types';

/**
 * La fecha como `YYYY-MM-DD` en la hora local del navegador: el valor de un `<input type="date">` y el sello de los
 * nombres de descarga. Una sola versión para todo el panel (§6).
 */
export function toLocalDayStamp(input: DateValueInput): string {
  const { date } = input;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Las dos fechas caen en el mismo día del calendario (hora local). */
function isSameCalendarDay(input: DatePairInput): boolean {
  const { first, second } = input;
  return first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth() && first.getDate() === second.getDate();
}

/** El día de ayer (hora local). */
function yesterday(): Date {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date;
}

/** Hora de la lista de chats: la hora si es de hoy, "Ayer", o la fecha corta (dd/mm/aa); `""` si no hay fecha válida. */
export function sidebarTime(input: Partial<IsoDateInput>): string {
  if (!input.date) return '';
  const date = new Date(input.date);
  if (isNaN(date.getTime())) return '';
  if (isSameCalendarDay({ first: date, second: new Date() })) {
    return date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  }
  if (isSameCalendarDay({ first: date, second: yesterday() })) return 'Ayer';
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

/** Los dos mensajes son del mismo día (para el separador de fecha del historial). */
export function isSameDay(input: IsoDatePairInput): boolean {
  return isSameCalendarDay({ first: new Date(input.first), second: new Date(input.second) });
}

/** Separador de fecha del historial: "Hoy", "Ayer" o la fecha larga ("3 de diciembre de 2026"). */
export function dayLabel(input: IsoDateInput): string {
  const date = new Date(input.date);
  if (isSameCalendarDay({ first: date, second: new Date() })) return 'Hoy';
  if (isSameCalendarDay({ first: date, second: yesterday() })) return 'Ayer';
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
}

/** Hora de un mensaje (hh:mm, formato del navegador). */
export function messageTime(input: IsoDateInput): string {
  return new Date(input.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Un día de calendario `YYYY-MM-DD` corto con su día de la semana, p. ej. "lun 30 nov" (Cartera, spec-18). Se lee a
 * mediodía UTC y se escribe en UTC para que ninguna zona horaria lo mueva de día.
 */
export function shortWeekDay(input: CalendarDayInput): string {
  const date = new Date(`${input.day}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).formatToParts(date);
  const byType = new Map(parts.map((item) => [item.type, item.value.split('.').join('')]));
  return `${byType.get('weekday') ?? ''} ${byType.get('day') ?? ''} ${byType.get('month') ?? ''}`;
}

/**
 * Fecha y hora completas con el formato del navegador en español de México, p. ej. "9/12/2026, 10:42:05" (historiales
 * del embudo y del bloqueo, cambios de cobertura y citas agendadas).
 */
export function localDateTime(input: IsoDateInput): string {
  return new Date(input.date).toLocaleString('es-MX');
}

/** Fecha y hora cortas en hora de México, p. ej. "8 dic, 10:42" (renglones de eventos a Meta en la ficha, spec-17 C1b). */
export function shortDateTime(input: IsoDateInput): string {
  const date = new Date(input.date);
  const day = date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' });
  const time = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Mexico_City' });
  return `${day}, ${time}`;
}
