// Types del reporte de "no te entendí" (spec-23 paso 1): lo que lee el script de la BD, el resumen por semana, la
// muestra anonimizada y los argumentos de la línea de comandos. Solo types (§2).
import type { CalendarDay } from "./date.types.js";

/** Desde cuándo leer (el día de `--since`, al inicio en hora de México) o `null` para leer todo. */
export type UnknownReportRangeInput = {
  since: Date | null;
};

/**
 * Un "no te entendí" ya emparejado, tal como sale del aggregate (sin `_id` ni waId): su día en México, si fue el del
 * 3.º seguido, el último entrante de los 10 min anteriores (tipo y texto; `null` si no hubo) y si el teléfono tiene
 * un `Credit` al correr el script.
 */
export type UnknownReplyLean = {
  day: CalendarDay;
  escalated: boolean;
  incomingType: string | null;
  incomingText: string | null;
  isClient: boolean;
};

/** Entrantes de texto de un día en México (`_id` es el día), tal como salen del aggregate. */
export type IncomingTextDayLean = {
  _id: CalendarDay;
  count: number;
};

/** Lo que el reporte lee de la BD: los "no te entendí" (más recientes primero) y los entrantes de texto por día. */
export type UnknownReportData = {
  replies: readonly UnknownReplyLean[];
  incomingDays: readonly IncomingTextDayLean[];
};

/**
 * Una semana del resumen (empieza en lunes, `week` es ese lunes). `unknownTotal` suma todos los "no te entendí";
 * se separan los que respondieron a un texto, a otro tipo o a nada en la ventana. `escalated` es `null` en las
 * semanas en que el 3.º aún no existía (antes del 2026-12-07). `unknownPercent` es sobre los entrantes de texto.
 */
export type UnknownWeekSummary = {
  week: CalendarDay;
  incomingTexts: number;
  unknownTotal: number;
  unknownFromText: number;
  unknownFromOtherType: number;
  unknownWithoutIncoming: number;
  unknownPercent: number | null;
  escalated: number | null;
};

/** Contadores de una semana mientras se arma el resumen (sin porcentaje). */
export type UnknownWeekCounts = Omit<UnknownWeekSummary, "unknownPercent">;

/** Entrada de la suma de un "no te entendí" a los contadores de su semana. */
export type UnknownReplyCountInput = {
  counts: UnknownWeekCounts;
  reply: UnknownReplyLean;
};

/** Entrada de la semana vacía: el lunes que la identifica. */
export type UnknownWeekInput = {
  week: CalendarDay;
};

/** Entrada del porcentaje de una semana: sus contadores. */
export type UnknownWeekCountsInput = {
  counts: UnknownWeekCounts;
};

/** Una fila de la muestra anonimizada: el día, el texto ya tapado y recortado, y si es cliente. */
export type UnknownSampleRow = {
  day: CalendarDay;
  text: string;
  isClient: boolean;
};

/** Entrada de la muestra: los "no te entendí" emparejados, más recientes primero. */
export type UnknownSampleInput = {
  replies: readonly UnknownReplyLean[];
};

/** Entrada de un texto de la muestra: el texto del entrante tal como se guardó. */
export type UnknownSampleTextInput = {
  text: string;
};

/** Argumentos ya validados del script: la carpeta de salida (absoluta) y el `--since` como momento. */
export type UnknownReportArgs = {
  outFolder: string;
  since: Date | null;
};

/** Resultado de leer los argumentos: válidos, o el motivo para negarse (se muestra junto con el uso). */
export type UnknownReportArgsOutcome = { ok: true; args: UnknownReportArgs } | { ok: false; reason: string };

/** Entrada de la lectura de argumentos: los de la línea de comandos, la carpeta actual y la raíz del repo. */
export type UnknownReportArgvInput = {
  argv: readonly string[];
  cwd: string;
  repoRoot: string;
};

/** Entrada de un archivo del reporte: lo que se leyó de la BD. */
export type UnknownReportFileInput = {
  data: UnknownReportData;
};
