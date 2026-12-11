// Días inhábiles del calendario único (spec-50 E1): carga los cambios a mano de WD al caché del calendario
// (utils/calendarOverrides.ts), arma la lista de un año para la Cartera y agrega o quita un día. Solo de hoy en
// adelante (P3): un día pasado no se cambia, para no recalcular hacia atrás la racha ni los atrasos. Los `dueDay` ya
// guardados no se recalculan al editar la lista.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { nonWorkingDayWriteFor, toNonWorkingDaysDto } from "../mappers/nonWorkingDay.mapper.js";
import { NonWorkingDayOverride } from "../models/NonWorkingDayOverride.js";
import type {
  NonWorkingDayChangeInput,
  NonWorkingDayOverrideRowLean,
  NonWorkingDaysDto,
  NonWorkingDaysReadInput
} from "../types/calendar.types.js";
import { setCalendarOverrides } from "../utils/calendarOverrides.js";
import { isOfficialHolidayInMexico, isWeekendInMexico, officialHolidaysOfYear, todayInMexico, yearOfDayInMexico } from "../utils/fecha.js";

/** Lo que se lee de cada cambio a mano. */
const OVERRIDE_PROJECTION = { _id: 0, day: 1, kind: 1 } as const;

/** Carga todos los cambios a mano de Mongo al caché del calendario. Se llama al arrancar y después de cada cambio. */
export async function loadCalendarOverrides(): Promise<void> {
  const overrides = await NonWorkingDayOverride.find({}, OVERRIDE_PROJECTION).lean<NonWorkingDayOverrideRowLean[]>();
  setCalendarOverrides({ overrides });
}

/** La lista de días inhábiles del año: festivos oficiales y bancarios que WD no quitó y los que agregó, con hoy. */
export async function readNonWorkingDays(input: NonWorkingDaysReadInput): Promise<NonWorkingDaysDto> {
  const { year } = input;
  const overrides = await NonWorkingDayOverride.find(
    { day: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } },
    OVERRIDE_PROJECTION
  ).lean<NonWorkingDayOverrideRowLean[]>();
  const today = todayInMexico({ now: input.now });
  return toNonWorkingDaysDto({ year, today, officials: officialHolidaysOfYear({ year }), overrides });
}

/**
 * Agrega o quita un día (spec-50 E1) y devuelve la lista de su año. Antes de hoy → 400 "Solo puedes cambiar días de
 * hoy en adelante." Lo que se escribe lo decide `nonWorkingDayWriteFor`: repetir el mismo cambio no hace nada (un doble
 * clic no duplica) y solo se quitan festivos oficiales o bancarios, o días que WD agregó. Después recarga el caché.
 */
export async function changeNonWorkingDay(input: NonWorkingDayChangeInput): Promise<NonWorkingDaysDto> {
  const { action, day, by, now } = input;
  if (day < todayInMexico({ now })) throw new PortfolioError({ portfolioCode: "DIA_PASADO" });
  const current = await NonWorkingDayOverride.findOne({ day }, OVERRIDE_PROJECTION).lean<NonWorkingDayOverrideRowLean>();
  const write = nonWorkingDayWriteFor({
    action,
    official: isOfficialHolidayInMexico({ day }),
    weekend: isWeekendInMexico({ day }),
    current: current?.kind ?? null
  });
  if (write.kind === "UPSERT") {
    await NonWorkingDayOverride.updateOne({ day }, { $set: { kind: write.overrideKind, by, at: now } }, { upsert: true });
  }
  if (write.kind === "DELETE" && current) await NonWorkingDayOverride.deleteOne({ day, kind: current.kind });
  await loadCalendarOverrides();
  return readNonWorkingDays({ year: yearOfDayInMexico({ day }), now });
}
