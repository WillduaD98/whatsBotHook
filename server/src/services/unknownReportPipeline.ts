// Lectura del reporte de "no te entendí" (spec-23 paso 1) como pipelines puros (§15), sobre `messages`. Uno empareja
// cada "no te entendí" (el texto de siempre o el aviso del 3.º seguido) con el último entrante de los 10 min
// anteriores y con si el teléfono tiene un `Credit`; el waId se usa dentro de Mongo y no sale. El otro cuenta los
// entrantes de texto por día de México. Sin BD: los ejecuta unknownReport.service.
import type { PipelineStage } from "mongoose";
import { UNKNOWN_ESCALATION_OPENING_TEXT } from "../shared/attentionMessages.constants.js";
import { UNKNOWN_REPORT_REPLY_WINDOW_MS } from "../shared/limits.constants.js";
import { UNKNOWN_INTENT_TEXT } from "../shared/navigation.constants.js";
import type { UnknownReportRangeInput } from "../types/unknownReport.types.js";
import { MEXICO_TIME_ZONE } from "../utils/fecha.js";
import { startsWithLiteral } from "../utils/textPatterns.js";

/** El día de México de `createdAt`, "YYYY-MM-DD". */
const MEXICO_DAY_EXPRESSION = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: MEXICO_TIME_ZONE } };

/** Solo desde `since` (si viene). */
function sinceFilter(input: UnknownReportRangeInput) {
  return input.since ? { createdAt: { $gte: input.since } } : {};
}

/** El último entrante del mismo teléfono en los 10 min antes del "no te entendí" (usa `{waId, direction, createdAt}`). */
const PREVIOUS_INCOMING_LOOKUP: PipelineStage.Lookup = {
  $lookup: {
    from: "messages",
    let: { waId: "$waId", at: "$createdAt" },
    pipeline: [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$waId", "$$waId"] },
              { $eq: ["$direction", "incoming"] },
              { $lt: ["$createdAt", "$$at"] },
              { $gte: ["$createdAt", { $subtract: ["$$at", UNKNOWN_REPORT_REPLY_WINDOW_MS] }] }
            ]
          }
        }
      },
      { $sort: { createdAt: -1 } },
      { $limit: 1 },
      { $project: { _id: 0, type: 1, text: 1 } }
    ],
    as: "incoming"
  }
};

/** Si el teléfono tiene algún `Credit` (spec-16; usa el índice de `Credit.waId`). */
const CREDIT_LOOKUP: PipelineStage.Lookup = {
  $lookup: {
    from: "credits",
    let: { waId: "$waId" },
    pipeline: [{ $match: { $expr: { $eq: ["$waId", "$$waId"] } } }, { $limit: 1 }, { $project: { _id: 1 } }],
    as: "credit"
  }
};

/** Lo único que sale de cada "no te entendí": sin `_id` ni waId. */
const REPLY_PROJECTION: PipelineStage.Project = {
  $project: {
    _id: 0,
    day: MEXICO_DAY_EXPRESSION,
    escalated: { $ne: ["$text", UNKNOWN_INTENT_TEXT] },
    incomingType: { $ifNull: [{ $arrayElemAt: ["$incoming.type", 0] }, null] },
    incomingText: { $ifNull: [{ $arrayElemAt: ["$incoming.text", 0] }, null] },
    isClient: { $gt: [{ $size: "$credit" }, 0] }
  }
};

/** Cada "no te entendí" (más recientes primero) con su entrante anterior y si es cliente. */
export function buildUnknownReplyPipeline(input: UnknownReportRangeInput): PipelineStage[] {
  const unknownTexts = [{ text: UNKNOWN_INTENT_TEXT }, { text: startsWithLiteral({ text: UNKNOWN_ESCALATION_OPENING_TEXT }) }];
  return [
    { $match: { direction: "outgoing", ...sinceFilter(input), $or: unknownTexts } },
    { $sort: { createdAt: -1 } },
    PREVIOUS_INCOMING_LOOKUP,
    CREDIT_LOOKUP,
    REPLY_PROJECTION
  ];
}

/** Los entrantes de texto contados por día de México (`_id` es el día). */
export function buildIncomingTextDaysPipeline(input: UnknownReportRangeInput): PipelineStage[] {
  return [
    { $match: { direction: "incoming", type: "text", ...sinceFilter(input) } },
    { $group: { _id: MEXICO_DAY_EXPRESSION, count: { $sum: 1 } } }
  ];
}
