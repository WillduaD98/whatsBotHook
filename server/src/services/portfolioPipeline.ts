// Lectura de la pantalla Cartera (spec-18 B1) como pipeline puro (§15): cada pago con su crédito activo (nombre y
// teléfono) y su pestaña calculada contra el día de hoy en México ("YYYY-MM-DD" se compara como texto: antes de hoy =
// atrasado, hoy = vence hoy, después = al corriente). Una sola consulta da la página de la pestaña (con búsqueda y, si
// se pidió, solo los créditos con comprobantes por revisar, spec-37), su total, los conteos de las 3 pestañas y lo
// pendiente de los atrasados. Sin BD: lo ejecuta portfolio.service.
import type { PipelineStage } from "mongoose";
import { PORTFOLIO_CURRENT_TAB, PORTFOLIO_LATE_TAB, PORTFOLIO_TODAY_TAB } from "../shared/creditPayment.constants.js";
import type {
  PortfolioCreditsFilterInput,
  PortfolioPipelineInput,
  PortfolioRowLookupInput,
  PortfolioSearchInput,
  PortfolioTab
} from "../types/portfolio.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { escapeRegex } from "../utils/textPatterns.js";
import { CREDIT_NUMBER_LENGTH_FIELD, creditNumberLengthStage, withoutCreditNumberLengthStage } from "./creditNumberSortPipeline.js";

/**
 * Orden de cada pestaña: atrasados y al corriente por fecha (más atraso arriba), vence hoy por nombre; en empate, por
 * número de crédito como número (largo y luego texto, spec-21).
 */
const TAB_SORT: Readonly<Record<PortfolioTab, Record<string, 1>>> = {
  late: { dueDay: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 },
  today: { creditName: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 },
  current: { dueDay: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 }
};

/** La pestaña de cada pago según su día frente a hoy. */
function tabExpression(input: PortfolioRowLookupInput) {
  return {
    $switch: {
      branches: [
        { case: { $lt: ["$dueDay", input.today] }, then: PORTFOLIO_LATE_TAB },
        { case: { $eq: ["$dueDay", input.today] }, then: PORTFOLIO_TODAY_TAB }
      ],
      default: PORTFOLIO_CURRENT_TAB
    }
  };
}

/** Lo pendiente de un pago: lo que toca (actualizado o, si no, el original) menos lo aplicado, nunca negativo. */
const PENDING_EXPRESSION = {
  $max: [0, { $subtract: [{ $ifNull: ["$currentAmount", "$originalAmount"] }, { $ifNull: ["$appliedTotal", 0] }] }]
};

/** Cada pago con su crédito activo (los liquidados o inactivos no aparecen), su nombre, su teléfono y su pestaña. */
export function buildPortfolioRowStages(input: PortfolioRowLookupInput): PipelineStage[] {
  return [
    { $lookup: { from: "credits", localField: "numeroCredito", foreignField: "numeroCredito", as: "credit" } },
    { $unwind: "$credit" },
    { $match: { "credit.activo": true } },
    { $addFields: { creditName: "$credit.nombre", waId: { $ifNull: ["$credit.waId", null] }, tab: tabExpression(input) } },
    { $project: { credit: 0 } }
  ];
}

/** Búsqueda por nombre (sin distinguir mayúsculas) o por número de crédito, siempre como texto literal (§24). */
function searchMatch(input: PortfolioSearchInput) {
  if (!input.q) return {};
  const byName = { creditName: { $regex: escapeRegex({ text: input.q }), $options: "i" } };
  const byNumber = { numeroCredito: { $regex: escapeRegex({ text: normalizeCreditNumber({ text: input.q }) || input.q }) } };
  return { $or: [byName, byNumber] };
}

/** Solo los créditos con comprobantes por revisar, si se pidió ese filtro (spec-37); sin filtro, nada. */
function onlyCreditsMatch(input: PortfolioCreditsFilterInput) {
  return input.onlyCredits ? { numeroCredito: { $in: [...input.onlyCredits] } } : {};
}

/**
 * La página de la pestaña, su total con la búsqueda (y el filtro de comprobantes por revisar, spec-37), los conteos de
 * las 3 pestañas y lo pendiente de los atrasados (estos dos, sin búsqueda ni filtro).
 */
export function buildPortfolioPipeline(input: PortfolioPipelineInput): PipelineStage[] {
  const inTab = { $match: { tab: input.tab, ...searchMatch(input), ...onlyCreditsMatch(input) } };
  return [
    ...buildPortfolioRowStages(input),
    {
      $facet: {
        items: [
          inTab,
          creditNumberLengthStage(),
          { $sort: TAB_SORT[input.tab] },
          { $skip: (input.page - 1) * input.pageSize },
          { $limit: input.pageSize },
          withoutCreditNumberLengthStage()
        ],
        total: [inTab, { $count: "count" }],
        tabCounts: [{ $group: { _id: "$tab", count: { $sum: 1 } } }],
        latePending: [{ $match: { tab: PORTFOLIO_LATE_TAB } }, { $group: { _id: null, total: { $sum: PENDING_EXPRESSION } } }]
      }
    }
  ];
}
