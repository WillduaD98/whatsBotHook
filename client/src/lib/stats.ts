// Estadísticas en el panel (spec-12): la llamada al servidor con la respuesta revisada por su schema y el rango de
// fechas con que abre la pantalla.
import { prospectStatsSchema } from '../schemas/stats.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  DefaultStatsRangeInput,
  ProspectStatsDto,
  ProspectStatsRequestInput,
  StatsDateRange
} from '../types/stats.types';
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { toLocalDayStamp } from './chatDates';
import { STATS_DEFAULT_RANGE_DAYS } from './limits';

/** Mensaje si las estadísticas no cargan o llegan con una forma inesperada. */
export const STATS_ERROR_MESSAGE = 'Error al cargar estadísticas';

/** Rango con que abre la pantalla: de hace `STATS_DEFAULT_RANGE_DAYS` días a hoy. */
export function defaultStatsRange(input: DefaultStatsRangeInput): StatsDateRange {
  const from = new Date(input.now);
  from.setDate(from.getDate() - STATS_DEFAULT_RANGE_DAYS);
  return { from: toLocalDayStamp({ date: from }), to: toLocalDayStamp({ date: input.now }) };
}

/** Pide las estadísticas del rango (las fechas vacías no se mandan). */
export async function fetchProspectStats(input: ProspectStatsRequestInput): Promise<ApiOutcome<ProspectStatsDto>> {
  const params = new URLSearchParams();
  if (input.range.from) params.set('from', input.range.from);
  if (input.range.to) params.set('to', input.range.to);
  const response = await apiFetch({ path: `/api/stats/prospectos?${params.toString()}`, token: input.authToken });
  return readSchemaResponse({ response, schema: prospectStatsSchema, invalidMessage: STATS_ERROR_MESSAGE });
}
