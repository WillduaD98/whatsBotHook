// Lectura de la pantalla Cartera (spec-18 B1) como pipeline puro (§15): cada pago con su crédito activo (nombre y
// teléfono), sus pagos restantes (spec-42) y su pestaña calculada contra hoy en México en días hábiles (spec-50 E4;
// "YYYY-MM-DD" se compara como texto: antes del último día hábil = atrasado, de ahí a hoy = vence hoy, después = al
// corriente; un liquidado no tiene pestaña de fecha). Una sola consulta da la página de la pestaña (con búsqueda y, si
// se pidió, solo los créditos con comprobantes por revisar, spec-37; cada renglón con su último recordatorio, spec-40,
// su racha, spec-42, y su nivel con su recompensa, spec-55 E3a), su total,
// los conteos de las pestañas (Renovaciones aparte: se cruza con las de fecha) y lo pendiente de los atrasados. Sin BD:
// lo ejecuta portfolio.service.
import type { PipelineStage } from "mongoose";
import { creditNumberSearchPattern } from "../mappers/credit.mapper.js";
import {
  PORTFOLIO_CURRENT_TAB,
  PORTFOLIO_LATE_TAB,
  PORTFOLIO_RENEWALS_TAB,
  PORTFOLIO_SETTLED_TAB,
  PORTFOLIO_TODAY_TAB
} from "../shared/creditPayment.constants.js";
import { RENEWAL_REMAINING_PAYMENTS } from "../shared/limits.constants.js";
import type {
  PortfolioCreditsFilterInput,
  PortfolioPipelineInput,
  PortfolioRowLookupInput,
  PortfolioSearchInput,
  PortfolioTab
} from "../types/portfolio.types.js";
import { escapeRegex } from "../utils/textPatterns.js";
import { CREDIT_NUMBER_LENGTH_FIELD, creditNumberLengthStage, withoutCreditNumberLengthStage } from "./creditNumberSortPipeline.js";

/**
 * Orden de cada pestaña: atrasados y al corriente por fecha (más atraso arriba), vence hoy por nombre, Renovaciones por
 * pagos restantes (los que menos tienen arriba, spec-42); en empate, por número de crédito como número (largo y luego
 * texto, spec-21).
 */
const TAB_SORT: Readonly<Record<PortfolioTab, Record<string, 1>>> = {
  late: { dueDay: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 },
  today: { creditName: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 },
  current: { dueDay: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 },
  renewals: { remainingPayments: 1, [CREDIT_NUMBER_LENGTH_FIELD]: 1, numeroCredito: 1 }
};

/** Renovaciones (spec-42): con avance y `RENEWAL_REMAINING_PAYMENTS` pagos restantes o menos (0 incluido). */
const RENEWALS_MATCH = { remainingPayments: { $ne: null, $lte: RENEWAL_REMAINING_PAYMENTS } };

/**
 * La pestaña de cada pago según su día (spec-50 E4, en días hábiles): atrasado si es anterior al último día hábil que
 * no pasa de hoy; vence hoy si va de ese día a hoy (un pago del viernes visto el sábado sigue aquí); si no, al
 * corriente. Un crédito liquidado (spec-42) no tiene pestaña de fecha. Es la única copia de la regla.
 */
function tabExpression(input: PortfolioRowLookupInput) {
  return {
    $switch: {
      branches: [
        { case: { $ne: [{ $ifNull: ["$settledAt", null] }, null] }, then: PORTFOLIO_SETTLED_TAB },
        { case: { $lt: ["$dueDay", input.lastBusinessDay] }, then: PORTFOLIO_LATE_TAB },
        { case: { $lte: ["$dueDay", input.today] }, then: PORTFOLIO_TODAY_TAB }
      ],
      default: PORTFOLIO_CURRENT_TAB
    }
  };
}

/** Lo pendiente de un pago: lo que toca (actualizado o, si no, el original) menos lo aplicado, nunca negativo. */
const PENDING_EXPRESSION = {
  $max: [0, { $subtract: [{ $ifNull: ["$currentAmount", "$originalAmount"] }, { $ifNull: ["$appliedTotal", 0] }] }]
};

/**
 * Cada pago con su crédito activo (los inactivos no aparecen), su nombre, su número de cliente (spec-56 E1c), su
 * teléfono, su pestaña y sus pagos restantes (spec-42; `null` sin avance).
 */
export function buildPortfolioRowStages(input: PortfolioRowLookupInput): PipelineStage[] {
  return [
    { $lookup: { from: "credits", localField: "numeroCredito", foreignField: "numeroCredito", as: "credit" } },
    { $unwind: "$credit" },
    { $match: { "credit.activo": true } },
    {
      $addFields: {
        creditName: "$credit.nombre",
        clientNumber: { $ifNull: ["$credit.numeroCliente", null] },
        waId: { $ifNull: ["$credit.waId", null] },
        tab: tabExpression(input),
        remainingPayments: { $ifNull: ["$progress.remainingPayments", null] }
      }
    },
    { $project: { credit: 0 } }
  ];
}

/**
 * La racha y el nivel del perfil del piloto de cada renglón (spec-42 y spec-55 E3a), con el nombre y la recompensa de
 * ese nivel del catálogo: el perfil con su mismo número de crédito Y su mismo teléfono (así, si el perfil se quedó con
 * otro teléfono, spec-41 H2, no se muestra). Exactamente uno → su `racha` y su `nivel`; 0 o varios → `null`. Va al
 * final de lo que ya se leyó (la página o un renglón), nunca antes de paginar: sin consultas por renglón.
 */
export function buildPilotoProfileStages(): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: "clientecreditos",
        localField: "numeroCredito",
        foreignField: "numeroCredito",
        let: { waId: "$waId" },
        pipeline: [{ $match: { $expr: { $eq: ["$waId", "$$waId"] } } }, { $limit: 2 }, { $project: { _id: 0, racha: 1, nivel: 1 } }],
        as: "pilotoProfiles"
      }
    },
    { $addFields: { pilotoProfile: { $cond: [{ $eq: [{ $size: "$pilotoProfiles" }, 1] }, { $first: "$pilotoProfiles" }, null] } } },
    { $addFields: { streak: { $ifNull: ["$pilotoProfile.racha", null] }, level: { $ifNull: ["$pilotoProfile.nivel", null] } } },
    ...buildLevelCatalogStages(),
    { $project: { pilotoProfiles: 0, pilotoProfile: 0 } }
  ];
}

/**
 * El nombre y la recompensa del nivel del renglón, del catálogo (spec-55 E3a): `null` si no hay nivel o si ese nivel
 * no está en el catálogo. Una recompensa vacía se queda `""`.
 */
function buildLevelCatalogStages(): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: "loyaltylevels",
        localField: "level",
        foreignField: "number",
        pipeline: [{ $limit: 1 }, { $project: { _id: 0, name: 1, reward: 1 } }],
        as: "levelEntries"
      }
    },
    {
      $addFields: {
        levelName: { $ifNull: [{ $first: "$levelEntries.name" }, null] },
        levelReward: { $ifNull: [{ $first: "$levelEntries.reward" }, null] }
      }
    },
    { $project: { levelEntries: 0 } }
  ];
}

/**
 * El último recordatorio mandado desde la Cartera a cada renglón (spec-40): el mensaje más reciente con su
 * `numeroCredito` (índice parcial `{ numeroCredito: 1, createdAt: -1 }` de Message), solo su estatus, su error y su
 * fecha; `null` si no tiene. Va al final de lo que ya se leyó (la página o un renglón), nunca antes de paginar.
 */
export function buildLastReminderStages(): PipelineStage.FacetPipelineStage[] {
  return [
    {
      $lookup: {
        from: "messages",
        localField: "numeroCredito",
        foreignField: "numeroCredito",
        pipeline: [
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              status: { $ifNull: ["$status", null] },
              deliveryError: { $ifNull: ["$deliveryError", null] },
              createdAt: 1
            }
          }
        ],
        as: "lastReminder"
      }
    },
    { $addFields: { lastReminder: { $ifNull: [{ $first: "$lastReminder" }, null] } } }
  ];
}

/**
 * Búsqueda por nombre (sin distinguir mayúsculas), por número de crédito o por número de cliente (spec-56 E1c, con el
 * mismo patrón que Créditos), siempre como texto literal (§24).
 */
function searchMatch(input: PortfolioSearchInput) {
  if (!input.q) return {};
  const byName = { creditName: { $regex: escapeRegex({ text: input.q }), $options: "i" } };
  const pattern = creditNumberSearchPattern({ text: input.q });
  return { $or: [byName, { numeroCredito: { $regex: pattern } }, { clientNumber: { $regex: pattern } }] };
}

/** Solo los créditos con comprobantes por revisar, si se pidió ese filtro (spec-37); sin filtro, nada. */
function onlyCreditsMatch(input: PortfolioCreditsFilterInput) {
  return input.onlyCredits ? { numeroCredito: { $in: [...input.onlyCredits] } } : {};
}

/** Los renglones de la pestaña pedida: Renovaciones por sus pagos restantes (spec-42); las de fecha, por su pestaña. */
function tabMatch(input: PortfolioPipelineInput) {
  return input.tab === PORTFOLIO_RENEWALS_TAB ? RENEWALS_MATCH : { tab: input.tab };
}

/**
 * La página de la pestaña (cada renglón con su último recordatorio, spec-40, su racha, spec-42, y su nivel, spec-55
 * E3a, leídos solo para los de la página), su total con la búsqueda (y el filtro de comprobantes por revisar,
 * spec-37), los conteos de las pestañas de fecha y de Renovaciones, y lo pendiente de los atrasados (estos tres, sin
 * búsqueda ni filtro).
 */
export function buildPortfolioPipeline(input: PortfolioPipelineInput): PipelineStage[] {
  const inTab = { $match: { ...tabMatch(input), ...searchMatch(input), ...onlyCreditsMatch(input) } };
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
          withoutCreditNumberLengthStage(),
          ...buildLastReminderStages(),
          ...buildPilotoProfileStages()
        ],
        total: [inTab, { $count: "count" }],
        tabCounts: [{ $group: { _id: "$tab", count: { $sum: 1 } } }],
        renewalCount: [{ $match: RENEWALS_MATCH }, { $count: "count" }],
        latePending: [{ $match: { tab: PORTFOLIO_LATE_TAB } }, { $group: { _id: null, total: { $sum: PENDING_EXPRESSION } } }]
      }
    }
  ];
}
