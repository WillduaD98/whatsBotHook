// Lecturas del tablero del embudo (spec-14 tarea A): las columnas de cada pestaña (prospectos por etapa, perdidos por
// motivo, clientes y asesor) con el contador de cada pestaña, y la ficha de una persona con su historial. Cada tarjeta
// lleva el detalle de su prospecto y su última campaña. Solo lee; los movimientos viven en funnel.service. Las
// respuestas tienen tope (§24).
import { toAsesorCards, toFunnelCard, toFunnelColumns, toLoadedClienteCards, toProspectsByWaId } from "../mappers/funnelDto.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { Conversation } from "../models/Conversation.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { FunnelStageChange } from "../models/FunnelStageChange.js";
import { Prospect } from "../models/Prospect.js";
import {
  FUNNEL_ASESOR_COLUMN,
  FUNNEL_LOADED_CLIENTS_COLUMN,
  FUNNEL_LOST_REASONS,
  FUNNEL_LOST_STAGE,
  FUNNEL_PLACED_STAGE,
  FUNNEL_PROSPECT_STAGES
} from "../shared/funnel.constants.js";
import { MAX_FUNNEL_HISTORY_LISTED, MAX_FUNNEL_ITEMS_PER_STAGE } from "../shared/limits.constants.js";
import type {
  FunnelBoardQuery,
  FunnelColumnRow,
  FunnelColumnsQueryInput,
  FunnelLeadIdInput,
  FunnelLeadLean,
  FunnelStageChangeLean,
  FunnelTab
} from "../types/funnel.types.js";
import type {
  AsesorConversationLean,
  FunnelBoard,
  FunnelCardSupport,
  FunnelColumn,
  FunnelCountRow,
  FunnelLeadDetail,
  FunnelLoadedClientsPipelineInput,
  FunnelProspectSummaryLean,
  FunnelTabCounts,
  FunnelWaIdsInput,
  LoadedClientsColumnRow
} from "../types/funnelBoard.types.js";
import { ATTENTION_TAB_FILTER } from "./asesorQueuePipeline.js";
import { findCampaignDisplayByWaId } from "./campaignTouch.service.js";
import { buildFunnelColumnsPipeline, buildLoadedClientsColumnPipeline, buildLoadedClientsCountPipeline } from "./funnelListPipeline.js";
import { findFunnelLeadOrThrow } from "./funnel.service.js";

/** Campos del prospecto que muestra la tarjeta (proyección mínima: ni fotos, ni comprobante, ni ubicación). */
const PROSPECT_SUMMARY_PROJECTION = { waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, _id: 0 } as const;

/** Datos de apoyo de las tarjetas de esos teléfonos: su prospecto y su última campaña (lecturas en paralelo). */
async function readCardSupport(input: FunnelWaIdsInput): Promise<FunnelCardSupport> {
  const waIds = [...input.waIds];
  const [prospects, campaignByWaId] = await Promise.all([
    Prospect.find({ waId: { $in: waIds } }, PROSPECT_SUMMARY_PROJECTION).lean<FunnelProspectSummaryLean[]>(),
    findCampaignDisplayByWaId({ waIds })
  ]);
  return { prospectsByWaId: toProspectsByWaId({ rows: prospects }), campaignByWaId };
}

/** Columnas de personas del embudo agrupadas por etapa o por motivo, en el orden de `keys`. */
async function readLeadColumns(input: FunnelColumnsQueryInput): Promise<FunnelColumn[]> {
  const { stages, groupBy, keys } = input;
  const rows = await FunnelLead.aggregate<FunnelColumnRow>(buildFunnelColumnsPipeline({ stages, groupBy }));
  const support = await readCardSupport({ waIds: rows.flatMap((row) => row.leads.map((lead) => lead.waId)) });
  return toFunnelColumns({ rows, keys, support });
}

/**
 * Contra qué comparan los pipelines de clientes cargados: la colección de las personas del embudo. Se lee al consultar
 * (no al cargar el módulo), cuando el modelo ya está listo.
 */
function loadedClientsPipelineInput(): FunnelLoadedClientsPipelineInput {
  return { funnelLeadsCollection: FunnelLead.collection.name };
}

/**
 * Clientes ya cargados del reporte del Piloto, los primeros que se cargaron primero. Quien ya está en Crédito colocado
 * sale solo en esa columna (spec-14 A2a, sin duplicados).
 */
async function readLoadedClientsColumn(): Promise<FunnelColumn> {
  const [row] = await ClienteCredito.aggregate<LoadedClientsColumnRow>(buildLoadedClientsColumnPipeline(loadedClientsPipelineInput()));
  const clientes = row?.clientes ?? [];
  const support = await readCardSupport({ waIds: clientes.map((cliente) => cliente.waId) });
  return { key: FUNNEL_LOADED_CLIENTS_COLUMN, count: row?.total[0]?.count ?? 0, cards: toLoadedClienteCards({ clientes, support }) };
}

/** Cuántos clientes cargados no están ya en Crédito colocado. */
async function countLoadedClientsNotPlaced(): Promise<number> {
  const [row] = await ClienteCredito.aggregate<FunnelCountRow>(buildLoadedClientsCountPipeline(loadedClientsPipelineInput()));
  return row?.count ?? 0;
}

/** Lo que se lee de cada conversación de la pestaña de atención (sin slots ni nada más). */
const ATTENTION_CONVERSATION_PROJECTION = { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 } as const;

/**
 * Pestaña "Atención personalizada" (WD, P2: apartado propio para saber a quién atender; spec-14 A4a): las
 * conversaciones en la cola o "Sin contestar", las de actividad más reciente primero, cada una con su solicitud y
 * cruzada con el embudo para mostrar su etapa si tiene.
 */
async function readAsesorColumn(): Promise<FunnelColumn> {
  const [conversations, count] = await Promise.all([
    Conversation.find(ATTENTION_TAB_FILTER, ATTENTION_CONVERSATION_PROJECTION)
      .sort({ lastUserInteractionAt: -1 })
      .limit(MAX_FUNNEL_ITEMS_PER_STAGE)
      .lean<AsesorConversationLean[]>(),
    Conversation.countDocuments(ATTENTION_TAB_FILTER)
  ]);
  const waIds = conversations.map((conversation) => conversation.waId);
  const [leads, support] = await Promise.all([
    FunnelLead.find({ waId: { $in: waIds } }).lean<FunnelLeadLean[]>(),
    readCardSupport({ waIds })
  ]);
  return { key: FUNNEL_ASESOR_COLUMN, count, cards: toAsesorCards({ conversations, leads, support }) };
}

/** Pestaña "Clientes": los que llegaron a Crédito colocado y los clientes ya cargados. */
async function readClientsColumns(): Promise<FunnelColumn[]> {
  const [placed, loaded] = await Promise.all([
    readLeadColumns({ stages: [FUNNEL_PLACED_STAGE], groupBy: "stage", keys: [FUNNEL_PLACED_STAGE] }),
    readLoadedClientsColumn()
  ]);
  return [...placed, loaded];
}

/**
 * Cuántas personas hay en cada pestaña. "Clientes" suma Crédito colocado y los clientes cargados que no están ya en
 * Crédito colocado: cada persona cuenta una vez.
 */
async function countTabs(): Promise<FunnelTabCounts> {
  const [prospectos, perdidos, placed, loaded, asesor] = await Promise.all([
    FunnelLead.countDocuments({ stage: { $in: [...FUNNEL_PROSPECT_STAGES] } }),
    FunnelLead.countDocuments({ stage: FUNNEL_LOST_STAGE }),
    FunnelLead.countDocuments({ stage: FUNNEL_PLACED_STAGE }),
    countLoadedClientsNotPlaced(),
    Conversation.countDocuments(ATTENTION_TAB_FILTER)
  ]);
  return { prospectos, perdidos, clientes: placed + loaded, asesor };
}

/** Cómo se lee cada pestaña. */
const BOARD_READERS: Readonly<Record<FunnelTab, () => Promise<FunnelColumn[]>>> = {
  prospectos: () => readLeadColumns({ stages: FUNNEL_PROSPECT_STAGES, groupBy: "stage", keys: FUNNEL_PROSPECT_STAGES }),
  perdidos: () => readLeadColumns({ stages: [FUNNEL_LOST_STAGE], groupBy: "lostReason", keys: FUNNEL_LOST_REASONS }),
  clientes: readClientsColumns,
  asesor: async () => [await readAsesorColumn()]
};

/** Las columnas de una pestaña del tablero (cada una con su conteo total y sus primeras tarjetas) y el contador de cada pestaña. */
export async function getFunnelBoard(input: FunnelBoardQuery): Promise<FunnelBoard> {
  const [columns, tabCounts] = await Promise.all([BOARD_READERS[input.tab](), countTabs()]);
  return { columns, tabCounts };
}

/** La ficha de una persona del embudo (404 si no existe) con su historial, lo más reciente primero. */
export async function getFunnelLeadDetail(input: FunnelLeadIdInput): Promise<FunnelLeadDetail> {
  const lead = await findFunnelLeadOrThrow(input);
  const [history, support] = await Promise.all([
    FunnelStageChange.find({ waId: lead.waId }).sort({ at: -1, _id: -1 }).limit(MAX_FUNNEL_HISTORY_LISTED).lean<FunnelStageChangeLean[]>(),
    readCardSupport({ waIds: [lead.waId] })
  ]);
  return { card: toFunnelCard({ lead, waId: lead.waId, support }), history };
}
