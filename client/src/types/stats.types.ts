// Types de la pantalla de Estadísticas del panel (spec-12): la respuesta del servidor (de su schema de Zod), el rango
// de fechas que se pide, el estado del hook y las props de sus piezas. Solo types (§25).
import type { z } from 'zod';
import type { prospectStatsItemSchema, prospectStatsSchema, statsCountRowSchema } from '../schemas/stats.schema';
import type { ApiAccessInput } from './api.types';

/** Una fila de conteo (por estado, intención o verificación). */
export type StatsCountRowDto = z.output<typeof statsCountRowSchema>;

/** Una conversación en el detalle. */
export type ProspectStatsItemDto = z.output<typeof prospectStatsItemSchema>;

/** Respuesta completa de `GET /api/stats/prospectos`. */
export type ProspectStatsDto = z.output<typeof prospectStatsSchema>;

/** Rango de fechas de las estadísticas, como lo da `<input type="date">` (`YYYY-MM-DD`). */
export type StatsDateRange = {
  from: string;
  to: string;
};

/** Entrada de `fetchProspectStats`: la sesión y el rango a pedir. */
export type ProspectStatsRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  range: StatsDateRange;
};

/** Entrada de `defaultStatsRange`: el momento actual (el rango va de 30 días antes a hoy). */
export type DefaultStatsRangeInput = {
  now: Date;
};

/** Lo que entrega `useProspectStats`: el rango en edición, aplicarlo, los datos, si cargan y su error. */
export type ProspectStatsState = {
  draft: StatsDateRange;
  setDraft: (range: StatsDateRange) => void;
  apply: () => void;
  data: ProspectStatsDto | null;
  loading: boolean;
  error: string | null;
};

/** Props de los filtros de fecha: el estado de la pantalla. */
export type StatsFiltersProps = {
  stats: ProspectStatsState;
};

/** Props de las tarjetas de totales. */
export type StatsCardsProps = {
  totals: ProspectStatsDto['totals'];
};

/** Props de una tabla de conteo: su título, el nombre de la columna y las filas. */
export type StatsCountTableProps = {
  title: string;
  keyHeader: string;
  rows: StatsCountRowDto[];
};

/** Props del detalle por conversación: las filas y si el servidor lo recortó a las más recientes (spec-49). */
export type StatsItemsTableProps = {
  items: ProspectStatsItemDto[];
  truncated: boolean;
};
