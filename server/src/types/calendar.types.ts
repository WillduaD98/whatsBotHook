// Types del calendario único (spec-50 E1): los cambios a mano de WD sobre los días inhábiles, el caché en memoria que
// consulta utils/fecha.ts, los festivos oficiales de un año, la lista que ve el panel y las entradas de sus piezas.
// Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { NonWorkingDayOverrideSchema } from "../models/NonWorkingDayOverride.js";
import type { NON_WORKING_DAY_OVERRIDE_KINDS, NON_WORKING_DAY_SOURCES } from "../shared/calendar.constants.js";
import type { CalendarDay } from "./date.types.js";

/** Cambio a mano sobre un día: agregarlo como inhábil o quitarlo de los festivos oficiales. */
export type NonWorkingDayOverrideKind = (typeof NON_WORKING_DAY_OVERRIDE_KINDS)[number];

/** De dónde sale un día inhábil de la lista: ley, bancario o agregado a mano. */
export type NonWorkingDaySource = (typeof NON_WORKING_DAY_SOURCES)[number];

/** Un cambio a mano tal como se guarda en Mongo. */
export type NonWorkingDayOverrideLean = InferSchemaType<typeof NonWorkingDayOverrideSchema> & {
  _id: Types.ObjectId;
  kind: NonWorkingDayOverrideKind;
};

/** Lo que se lee de cada cambio a mano para el caché y la lista. */
export type NonWorkingDayOverrideRowLean = Pick<NonWorkingDayOverrideLean, "day" | "kind">;

/** Los cambios a mano ya cargados en memoria: los días agregados y los festivos oficiales quitados. */
export type CalendarOverrides = {
  added: ReadonlySet<CalendarDay>;
  removed: ReadonlySet<CalendarDay>;
};

/** Entrada de `setCalendarOverrides`: los cambios a mano leídos de Mongo. */
export type CalendarOverridesInput = {
  overrides: readonly NonWorkingDayOverrideRowLean[];
};

/** Un festivo oficial de México (LFT art. 74 o bancario) de `date-holidays`: su día, su nombre y de dónde sale. */
export type OfficialHoliday = {
  day: CalendarDay;
  name: string;
  source: Exclude<NonWorkingDaySource, "AGREGADO">;
};

/** Entrada de una función que trabaja sobre un año del calendario. */
export type CalendarYearInput = {
  year: number;
};

/** Un día inhábil de la lista del panel: el día, su nombre (los agregados a mano no tienen) y de dónde sale. */
export type NonWorkingDayDto = {
  day: CalendarDay;
  name: string | null;
  source: NonWorkingDaySource;
};

/** La lista de días inhábiles de un año para el panel, en orden, y el día de hoy (antes de hoy no se cambia nada). */
export type NonWorkingDaysDto = {
  year: number;
  today: CalendarDay;
  days: NonWorkingDayDto[];
};

/** Entrada de `toNonWorkingDaysDto`: el año, hoy, sus festivos oficiales y los cambios a mano. */
export type NonWorkingDaysDtoInput = CalendarYearInput & {
  today: CalendarDay;
  officials: readonly OfficialHoliday[];
  overrides: readonly NonWorkingDayOverrideRowLean[];
};

/** Qué pide WD sobre un día: agregarlo como inhábil o quitarlo de la lista. */
export type NonWorkingDayAction = "ADD" | "REMOVE";

/**
 * Qué se escribe en Mongo para un cambio: guardar el día como agregado o como quitado, borrar el cambio a mano que
 * tenía (vuelve a como dice la ley), o nada (ya estaba así).
 */
export type NonWorkingDayWrite = { kind: "UPSERT"; overrideKind: NonWorkingDayOverrideKind } | { kind: "DELETE" } | { kind: "NONE" };

/**
 * Entrada de `nonWorkingDayWriteFor`: lo que pide WD, si el día es festivo oficial, si cae en fin de semana y el cambio
 * a mano que ya tiene (`null` si no tiene).
 */
export type NonWorkingDayWriteInput = {
  action: NonWorkingDayAction;
  official: boolean;
  weekend: boolean;
  current: NonWorkingDayOverrideKind | null;
};

/** Entrada de un cambio desde el panel: qué pide, el día, quién lo pide (del token) y el momento actual. */
export type NonWorkingDayChangeInput = {
  action: NonWorkingDayAction;
  day: CalendarDay;
  by: string;
  now: Date;
};

/** Entrada de la lectura de la lista: el año y el momento actual. */
export type NonWorkingDaysReadInput = CalendarYearInput & {
  now: Date;
};

/** Entrada de la lectura del query de la lista: el query crudo de Express y el año de hoy (si no se pide otro). */
export type NonWorkingDaysQueryInput = {
  query: unknown;
  currentYear: number;
};

/** Entrada de la lectura del body o de los params con el día. */
export type NonWorkingDayRequestInput = {
  value: unknown;
};
