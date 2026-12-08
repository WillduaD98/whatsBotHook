// Lectura de la BD para el reporte de "no te entendí" (spec-23 paso 1). Solo lectura: no escribe nada. El waId no
// sale de los pipelines (unknownReportPipeline.ts).
import { Message } from "../models/Message.js";
import type { IncomingTextDayLean, UnknownReplyLean, UnknownReportData, UnknownReportRangeInput } from "../types/unknownReport.types.js";
import { buildIncomingTextDaysPipeline, buildUnknownReplyPipeline } from "./unknownReportPipeline.js";

/** Los "no te entendí" emparejados (más recientes primero) y los entrantes de texto por día, desde `since`. */
export async function readUnknownReportData(input: UnknownReportRangeInput): Promise<UnknownReportData> {
  const [replies, incomingDays] = await Promise.all([
    Message.aggregate<UnknownReplyLean>(buildUnknownReplyPipeline(input)).allowDiskUse(true),
    Message.aggregate<IncomingTextDayLean>(buildIncomingTextDaysPipeline(input))
  ]);
  return { replies, incomingDays };
}
