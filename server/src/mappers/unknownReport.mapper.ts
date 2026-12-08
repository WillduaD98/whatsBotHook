// Transformaciones puras del reporte de "no te entendí" (spec-23 paso 1), sin BD: el resumen por semana (lunes en
// México), la muestra anonimizada (dígitos largos tapados y texto recortado) y las filas de los dos CSV.
import {
  UNKNOWN_ESCALATION_FIRST_WEEK,
  UNKNOWN_SAMPLE_CLIENT_LABELS,
  UNKNOWN_SAMPLE_HEADER,
  UNKNOWN_SUMMARY_HEADER,
  UNKNOWN_SUMMARY_NOTES
} from "../shared/unknownReport.constants.js";
import { UNKNOWN_REPORT_MAX_TEXT_LENGTH, UNKNOWN_REPORT_SAMPLE_MAX_ROWS } from "../shared/limits.constants.js";
import type { CsvValue } from "../types/csv.types.js";
import type { CalendarDay } from "../types/date.types.js";
import type {
  UnknownReplyCountInput,
  UnknownReportFileInput,
  UnknownSampleInput,
  UnknownSampleRow,
  UnknownSampleTextInput,
  UnknownWeekCounts,
  UnknownWeekCountsInput,
  UnknownWeekInput,
  UnknownWeekSummary
} from "../types/unknownReport.types.js";
import { mondayOfWeekInMexico } from "../utils/fecha.js";
import { maskLongDigitRuns, truncateText } from "../utils/normalize.js";

/** Tipo de mensaje entrante de texto, como lo guarda `Message.type`. */
const TEXT_MESSAGE_TYPE = "text";

/** Una semana sin nada contado; antes de que existiera el 3.º, `escalated` queda `null`. */
function emptyWeek(input: UnknownWeekInput): UnknownWeekCounts {
  return {
    week: input.week,
    incomingTexts: 0,
    unknownTotal: 0,
    unknownFromText: 0,
    unknownFromOtherType: 0,
    unknownWithoutIncoming: 0,
    escalated: input.week < UNKNOWN_ESCALATION_FIRST_WEEK ? null : 0
  };
}

/** Suma un "no te entendí" a su semana: al total, a lo que lo provocó y, si fue el 3.º, a "llegaron al 3.º". */
function countReply(input: UnknownReplyCountInput): void {
  const { counts, reply } = input;
  counts.unknownTotal += 1;
  if (reply.incomingType === null) counts.unknownWithoutIncoming += 1;
  else if (reply.incomingType === TEXT_MESSAGE_TYPE) counts.unknownFromText += 1;
  else counts.unknownFromOtherType += 1;
  if (reply.escalated && counts.escalated !== null) counts.escalated += 1;
}

/** El % de los entrantes de texto que terminaron en "no te entendí", con un decimal; sin entrantes → `null`. */
function withPercent(input: UnknownWeekCountsInput): UnknownWeekSummary {
  const { counts } = input;
  const unknownPercent = counts.incomingTexts > 0 ? Math.round((counts.unknownFromText / counts.incomingTexts) * 1000) / 10 : null;
  return { ...counts, unknownPercent };
}

/** El resumen por semana (de la más antigua a la más reciente), con los entrantes de texto y los "no te entendí". */
export function toUnknownWeekSummaries(input: UnknownReportFileInput): UnknownWeekSummary[] {
  const weeks = new Map<CalendarDay, UnknownWeekCounts>();
  const countsOf = (day: CalendarDay): UnknownWeekCounts => {
    const week = mondayOfWeekInMexico({ day });
    const counts = weeks.get(week) ?? emptyWeek({ week });
    weeks.set(week, counts);
    return counts;
  };
  for (const incomingDay of input.data.incomingDays) countsOf(incomingDay._id).incomingTexts += incomingDay.count;
  for (const reply of input.data.replies) countReply({ counts: countsOf(reply.day), reply });
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)).map((counts) => withPercent({ counts }));
}

/** El texto de un entrante para la muestra: primero se tapan los dígitos largos y después se recorta. */
export function toUnknownSampleText(input: UnknownSampleTextInput): string {
  return truncateText({ text: maskLongDigitRuns({ text: input.text }), maxLength: UNKNOWN_REPORT_MAX_TEXT_LENGTH });
}

/** La muestra: los más recientes que respondieron a un texto (no vacío), hasta el tope, sin waId ni nombre. */
export function toUnknownSampleRows(input: UnknownSampleInput): UnknownSampleRow[] {
  return input.replies
    .filter((reply) => reply.incomingType === TEXT_MESSAGE_TYPE && Boolean(reply.incomingText?.trim()))
    .slice(0, UNKNOWN_REPORT_SAMPLE_MAX_ROWS)
    .map((reply) => ({ day: reply.day, text: toUnknownSampleText({ text: reply.incomingText ?? "" }), isClient: reply.isClient }));
}

/** Las filas del CSV del resumen: las notas, una fila vacía, el encabezado y una fila por semana. */
export function toUnknownSummaryCsvRows(input: UnknownReportFileInput): CsvValue[][] {
  const weeks = toUnknownWeekSummaries(input).map((week) => [
    week.week,
    week.incomingTexts,
    week.unknownTotal,
    week.unknownFromText,
    week.unknownPercent ?? "",
    week.unknownFromOtherType,
    week.unknownWithoutIncoming,
    week.escalated ?? ""
  ]);
  return [...UNKNOWN_SUMMARY_NOTES.map((note) => [note]), [], [...UNKNOWN_SUMMARY_HEADER], ...weeks];
}

/** Las filas del CSV de la muestra: el encabezado y una fila por mensaje, con `destino_correcto` vacío. */
export function toUnknownSampleCsvRows(input: UnknownReportFileInput): CsvValue[][] {
  const rows = toUnknownSampleRows({ replies: input.data.replies }).map((row) => [
    row.day,
    row.text,
    row.isClient ? UNKNOWN_SAMPLE_CLIENT_LABELS.yes : UNKNOWN_SAMPLE_CLIENT_LABELS.no,
    ""
  ]);
  return [[...UNKNOWN_SAMPLE_HEADER], ...rows];
}
