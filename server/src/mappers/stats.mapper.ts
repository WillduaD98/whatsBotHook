// Estadísticas del panel (spec-12, reescrito en spec-49 con el mismo resultado): lee el rango de la consulta, normaliza
// las claves guardadas, junta los conteos de Mongo, los ordena con sus etiquetas y arma la respuesta. Puro, sin BD.
import { CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import type {
  ProspectStatsDto,
  ProspectStatsDtoInput,
  ProspectStatsItemDto,
  ProspectStatsItemDtoInput,
  StatsCountRowDto,
  StatsCountRowsInput,
  StatsDayInput,
  StatsKeyInput,
  StatsQueryInput,
  StatsRankInput,
  StatsRange,
  StatsRawKeyInput
} from "../types/stats.types.js";

/** Clave de una etapa o intención vacía o que no es texto. */
const UNKNOWN_KEY = "UNKNOWN";

/** Estado de verificación de quien no tiene uno de texto. */
const NOT_VERIFIED_KEY = "NONE";

/** Etapas que salen primero, en este orden; las demás después, por orden alfabético. */
const STAGE_ORDER = ["start", "ASESOR"] as const;

/** Intenciones que salen primero, en este orden; las demás después, por orden alfabético. */
const INTENT_ORDER = ["SALUDO", "REQUISITOS", "MONTOS_PLAZOS", "EXPLICACION", "SOLICITUD", "CONFIANZA", "ASESOR", "UNKNOWN"] as const;

/** Etiqueta de cada etapa conocida; otra etapa se muestra tal cual. */
const STAGE_LABELS: Readonly<Record<string, string>> = { start: "Menú principal", ASESOR: "Asesor" };

/** Etiqueta de cada intención conocida; otra intención se muestra tal cual. */
const INTENT_LABELS: Readonly<Record<string, string>> = {
  SALUDO: "Menú inicial",
  FAQ_MENU: "Menú FAQ",
  REQUISITOS: "Requisitos",
  MONTOS_PLAZOS: "Montos y plazos",
  EXPLICACION: "Explicación / Cómo funciona",
  SOLICITUD: "Solicitud (intención)",
  CONFIANZA: "Confianza",
  ASESOR: "Asesor",
  UNKNOWN: "Unknown"
};

/** Etiqueta de cada estado de verificación conocido; otro estado se muestra tal cual. */
const STATUS_LABELS: Readonly<Record<string, string>> = { NONE: "Sin verificar" };

/** Un lado del rango: un texto de fecha legible, o `null` (no vino, viene vacío o no se puede leer: no filtra). */
function toDateOrNull(input: StatsRawKeyInput): Date | null {
  if (typeof input.value !== "string" || input.value.trim().length === 0) return null;
  const date = new Date(input.value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** El mismo día a las 23:59:59.999 (hora del servidor), para que `to` incluya todo ese día. */
function endOfDay(input: StatsDayInput): Date {
  const end = new Date(input.date);
  end.setHours(23, 59, 59, 999);
  return end;
}

/** El rango de la consulta: `from` tal cual y `to` hasta el fin de su día. Lo que no se puede leer no filtra. */
export function toStatsRange(input: StatsQueryInput): StatsRange {
  const from = toDateOrNull({ value: input.from });
  const to = toDateOrNull({ value: input.to });
  return { from, to: to ? endOfDay({ date: to }) : null };
}

/** Etapa o intención guardada: el texto sin espacios a los lados, o `UNKNOWN` si falta, viene vacío o no es texto. */
export function normalizeTextKey(input: StatsRawKeyInput): string {
  return typeof input.value === "string" && input.value.trim().length > 0 ? input.value.trim() : UNKNOWN_KEY;
}

/** Estado de verificación guardado: el texto tal cual, o `NONE` si no es texto. */
export function normalizeStatusKey(input: StatsRawKeyInput): string {
  return typeof input.value === "string" ? input.value : NOT_VERIFIED_KEY;
}

/** Etiqueta de una etapa. */
function stageLabel(input: StatsKeyInput): string {
  return STAGE_LABELS[input.key] ?? input.key;
}

/** Etiqueta de una intención. */
function intentLabel(input: StatsKeyInput): string {
  return INTENT_LABELS[input.key] ?? input.key;
}

/** Etiqueta de un estado de verificación. */
function statusLabel(input: StatsKeyInput): string {
  return STATUS_LABELS[input.key] ?? input.key;
}

/** Lugar de una clave en el orden preferido; las que no están en él van todas después, empatadas. */
function rankOf(input: StatsRankInput): number {
  const index = input.preferredOrder.indexOf(input.key);
  return index === -1 ? input.preferredOrder.length : index;
}

/**
 * Filas de un conteo: junta los grupos de Mongo que quedan con la misma clave ya normalizada (p. ej. "start" y
 * " start"), las ordena (primero las de `preferredOrder`, en ese orden; después las demás por orden alfabético) y les
 * pone su etiqueta.
 */
export function toCountRows(input: StatsCountRowsInput): StatsCountRowDto[] {
  const { preferredOrder } = input;
  const counts = new Map<string, number>();
  for (const row of input.rows) {
    const key = input.normalize({ value: row._id });
    counts.set(key, (counts.get(key) ?? 0) + row.count);
  }
  return Array.from(counts.entries())
    .sort(
      ([first], [second]) =>
        rankOf({ key: first, preferredOrder }) - rankOf({ key: second, preferredOrder }) || first.localeCompare(second)
    )
    .map(([key, count]) => ({ key, label: input.label({ key }), count }));
}

/**
 * Una conversación del detalle como la recibe el panel. Sin `stage` guardado cuenta como "start" (el default del
 * modelo, que `.lean()` no pone): sale "Menú principal", como antes de spec-49.
 */
export function toProspectStatsItemDto(input: ProspectStatsItemDtoInput): ProspectStatsItemDto {
  const { item } = input;
  return {
    waId: item.waId,
    verificationStatus: normalizeStatusKey({ value: item.verificationStatus }),
    lastStage: normalizeTextKey({ value: item.stage ?? CONVERSATION_START_STAGE }),
    lastIntent: normalizeTextKey({ value: item.lastIntent }),
    lastUserInteractionAt: new Date(item.lastUserInteractionAt).toISOString(),
    createdAt: new Date(item.createdAt).toISOString(),
    updatedAt: new Date(item.updatedAt).toISOString()
  };
}

/** La respuesta completa: rango, totales, conteos ordenados, el detalle y si se recortó (spec-49). */
export function toProspectStatsDto(input: ProspectStatsDtoInput): ProspectStatsDto {
  const { range, groups, items, itemsTruncated } = input.stats;
  const byVerificationStatus = toCountRows({ rows: groups.byStatus, normalize: normalizeStatusKey, preferredOrder: [], label: statusLabel });
  const prospects = byVerificationStatus.reduce((total, row) => total + row.count, 0);
  const sinVerificar = byVerificationStatus.find((row) => row.key === NOT_VERIFIED_KEY)?.count ?? 0;
  return {
    range: { from: range.from?.toISOString() ?? null, to: range.to?.toISOString() ?? null },
    totals: { prospects, sinVerificar },
    counts: {
      byLastStage: toCountRows({ rows: groups.byStage, normalize: normalizeTextKey, preferredOrder: STAGE_ORDER, label: stageLabel }),
      byLastIntent: toCountRows({ rows: groups.byIntent, normalize: normalizeTextKey, preferredOrder: INTENT_ORDER, label: intentLabel }),
      byVerificationStatus
    },
    items: items.map((item) => toProspectStatsItemDto({ item })),
    itemsTruncated
  };
}
