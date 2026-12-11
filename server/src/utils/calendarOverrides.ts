// Caché en memoria de los cambios a mano al calendario único (spec-50 E1, opción A): los días que WD agregó como
// inhábiles y los festivos oficiales que quitó. Lo consulta utils/fecha.ts sin cambiar la firma de sus funciones; vacío
// se comporta igual que antes de spec-50. Lo llena nonWorkingDay.service desde Mongo al arrancar y después de cada
// cambio. Supone una sola instancia del servidor (como los barridos): otra instancia no vería el cambio hasta recargar.
import type { CalendarOverrides, CalendarOverridesInput } from "../types/calendar.types.js";
import type { CalendarDayInput } from "../types/date.types.js";

/** Estado del módulo: se reemplaza completo en cada carga, nunca se modifica por partes. */
let overrides: CalendarOverrides = { added: new Set(), removed: new Set() };

/** Reemplaza el caché con los cambios a mano leídos de Mongo (todos, de cualquier año). */
export function setCalendarOverrides(input: CalendarOverridesInput): void {
  const added = input.overrides.filter((override) => override.kind === "AGREGAR").map((override) => override.day);
  const removed = input.overrides.filter((override) => override.kind === "QUITAR").map((override) => override.day);
  overrides = { added: new Set(added), removed: new Set(removed) };
}

/** WD agregó el día como inhábil. */
export function isAddedNonWorkingDay(input: CalendarDayInput): boolean {
  return overrides.added.has(input.day);
}

/** WD quitó el día de los festivos oficiales o bancarios (ese día sí se trabaja). */
export function isRemovedHoliday(input: CalendarDayInput): boolean {
  return overrides.removed.has(input.day);
}
