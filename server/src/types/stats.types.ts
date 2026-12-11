// Types de la pantalla de Estadísticas del panel (`GET /api/stats/prospectos`, spec-12; con tope en spec-49): el rango
// pedido, los conteos que agrupa Mongo, las conversaciones que se listan y la respuesta. Solo types (§2).
import type { ConversationLean } from "./conversation.types.js";

/** Entrada de `toStatsRange`: `from` y `to` de la consulta, tal como llegan (`YYYY-MM-DD` o cualquier otra cosa). */
export type StatsQueryInput = {
  from: unknown;
  to: unknown;
};

/** Entrada de `endOfDay`: el día que se pidió como `to`. */
export type StatsDayInput = {
  date: Date;
};

/** Rango ya leído: cada lado es una fecha o `null` (no vino o no se pudo leer: no filtra). `to` ya es fin de día. */
export type StatsRange = {
  from: Date | null;
  to: Date | null;
};

/** Un grupo que cuenta Mongo: el valor guardado tal cual (puede faltar o no ser texto) y cuántas conversaciones. */
export type StatsGroupRow = {
  _id: unknown;
  count: number;
};

/** Los tres conteos de Mongo (un `$facet`): por etapa, por última intención y por estado de verificación. */
export type StatsGroups = {
  byStage: StatsGroupRow[];
  byIntent: StatsGroupRow[];
  byStatus: StatsGroupRow[];
};

/** Conversación del detalle, leída con `.lean()` con solo los campos que se muestran. */
export type ProspectStatsItemLean = Pick<
  ConversationLean,
  "waId" | "verificationStatus" | "stage" | "lastIntent" | "lastUserInteractionAt" | "createdAt" | "updatedAt"
>;

/** Lo que lee el service: el rango, los conteos y hasta `MAX_STATS_ITEMS` conversaciones (y si había más). */
export type ProspectStats = {
  range: StatsRange;
  groups: StatsGroups;
  items: ProspectStatsItemLean[];
  itemsTruncated: boolean;
};

/** Entrada de `toProspectStatsDto`: lo que leyó el service. */
export type ProspectStatsDtoInput = {
  stats: ProspectStats;
};

/** Entrada de las funciones que leen una clave guardada (etapa, intención o estado), que puede no ser texto. */
export type StatsRawKeyInput = {
  value: unknown;
};

/** Entrada de las etiquetas: la clave ya normalizada. */
export type StatsKeyInput = {
  key: string;
};

/** Entrada de `rankOf`: la clave ya normalizada y el orden preferido de su conteo. */
export type StatsRankInput = StatsKeyInput & {
  preferredOrder: readonly string[];
};

/** Entrada de `toCountRows`: los grupos de Mongo, cómo normalizar su clave, el orden preferido y la etiqueta. */
export type StatsCountRowsInput = {
  rows: StatsGroupRow[];
  normalize: (input: StatsRawKeyInput) => string;
  preferredOrder: readonly string[];
  label: (input: StatsKeyInput) => string;
};

/** Entrada de `toProspectStatsItemDto`: una conversación del detalle. */
export type ProspectStatsItemDtoInput = {
  item: ProspectStatsItemLean;
};

/** Una fila de conteo como la recibe el panel: la clave, su etiqueta y cuántas conversaciones. */
export type StatsCountRowDto = {
  key: string;
  label: string;
  count: number;
};

/** Una conversación del detalle como la recibe el panel (fechas ISO). */
export type ProspectStatsItemDto = {
  waId: string;
  verificationStatus: string;
  lastStage: string;
  lastIntent: string;
  lastUserInteractionAt: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * Respuesta de las estadísticas: el rango, los totales y conteos (de TODAS las conversaciones del rango), el detalle
 * (las `MAX_STATS_ITEMS` más recientes) y si se recortó (spec-49).
 */
export type ProspectStatsDto = {
  range: { from: string | null; to: string | null };
  totals: { prospects: number; sinVerificar: number };
  counts: {
    byLastStage: StatsCountRowDto[];
    byLastIntent: StatsCountRowDto[];
    byVerificationStatus: StatsCountRowDto[];
  };
  items: ProspectStatsItemDto[];
  itemsTruncated: boolean;
};
