// Piezas puras de "Días inhábiles" de la Cartera (spec-50 E1): leer el año y el día que llegan del panel (Zod), decidir
// qué se escribe en Mongo para agregar o quitar un día y armar la lista del año que ve el panel. Sin BD ni red.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { nonWorkingDaySchema, nonWorkingDaysQuerySchema } from "../schemas/nonWorkingDay.schema.js";
import type {
  NonWorkingDayDto,
  NonWorkingDayRequestInput,
  NonWorkingDaysDto,
  NonWorkingDaysDtoInput,
  NonWorkingDaysQueryInput,
  NonWorkingDayWrite,
  NonWorkingDayWriteInput
} from "../types/calendar.types.js";
import type { CalendarDay } from "../types/date.types.js";
import { startOfCalendarDayInMexico } from "../utils/fecha.js";

/** El año de la lista: el que pide el panel o, sin él, el de hoy. Fuera de los topes o no entero → 400. */
export function toNonWorkingDaysYear(input: NonWorkingDaysQueryInput): number {
  const parsed = nonWorkingDaysQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data.year ?? input.currentYear;
}

/** El día del body (agregar) o de la ruta (quitar): "YYYY-MM-DD" de un día que existe ("2026-02-30" no); si no, 400. */
export function toNonWorkingDay(input: NonWorkingDayRequestInput): CalendarDay {
  const parsed = nonWorkingDaySchema.safeParse(input.value);
  if (!parsed.success || !startOfCalendarDayInMexico({ day: parsed.data.day })) {
    throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  }
  return parsed.data.day;
}

/**
 * Qué se escribe al agregar un día: si era un festivo que WD quitó, se borra ese cambio (vuelve a ser inhábil); si ya
 * es inhábil (festivo, fin de semana o ya agregado), nada; si no, se guarda como agregado.
 */
function addWriteFor(input: NonWorkingDayWriteInput): NonWorkingDayWrite {
  if (input.current === "QUITAR") return { kind: "DELETE" };
  if (input.current === "AGREGAR" || input.official || input.weekend) return { kind: "NONE" };
  return { kind: "UPSERT", overrideKind: "AGREGAR" };
}

/**
 * Qué se escribe al quitar un día: si WD lo había agregado, se borra ese cambio; si es festivo oficial o bancario, se
 * guarda como quitado (ese día sí se trabaja); si ya estaba quitado o es un día hábil, nada (solo se quitan festivos).
 */
function removeWriteFor(input: NonWorkingDayWriteInput): NonWorkingDayWrite {
  if (input.current === "AGREGAR") return { kind: "DELETE" };
  if (input.current === "QUITAR" || !input.official) return { kind: "NONE" };
  return { kind: "UPSERT", overrideKind: "QUITAR" };
}

/** Qué se escribe en Mongo para lo que pide WD sobre un día (ver `addWriteFor` y `removeWriteFor`). */
export function nonWorkingDayWriteFor(input: NonWorkingDayWriteInput): NonWorkingDayWrite {
  return input.action === "ADD" ? addWriteFor(input) : removeWriteFor(input);
}

/**
 * La lista del año para el panel: los festivos oficiales y bancarios que WD no quitó, con su nombre, y los días que
 * agregó a mano, en orden de día.
 */
export function toNonWorkingDaysDto(input: NonWorkingDaysDtoInput): NonWorkingDaysDto {
  const removed = new Set(input.overrides.filter((override) => override.kind === "QUITAR").map((override) => override.day));
  const officials: NonWorkingDayDto[] = input.officials
    .filter((holiday) => !removed.has(holiday.day))
    .map((holiday) => ({ day: holiday.day, name: holiday.name, source: holiday.source }));
  const added: NonWorkingDayDto[] = input.overrides
    .filter((override) => override.kind === "AGREGAR")
    .map((override) => ({ day: override.day, name: null, source: "AGREGADO" }));
  const days = [...officials, ...added].sort((a, b) => a.day.localeCompare(b.day));
  return { year: input.year, today: input.today, days };
}
