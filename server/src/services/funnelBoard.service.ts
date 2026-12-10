// Lecturas del tablero del embudo (spec-14 tarea A): las columnas de cada pestaña (prospectos por etapa, perdidos por
// motivo, clientes y asesor) con el contador de cada pestaña. Cada tarjeta lleva el detalle de su prospecto, su última
// campaña y el id de su conversación (funnelCardSupport.service). La ficha vive en funnelDetail.service. Solo lee; los
// movimientos viven en funnel.service. Las respuestas tienen tope (§24). La pestaña de atención se lee una vez por
// consulta (attentionPending.service): de ahí salen su columna y su contador (spec-14 A6b). Las tarjetas de "Solicitud
// completa" y "Cita agendada" llevan quién mandó el último mensaje (spec-30), en una sola consulta por tablero. Aparte,
// el aviso de los morosos que detectó el sistema (bloqueados o marcados para atención, spec-35), con las mismas
// tarjetas. Cada pestaña cuenta también sus tarjetas "Por confirmar" (spec-36), sin el tope por columna.
import { toAutoBlockNoticeItems } from "../mappers/autoBlockNotice.mapper.js";
import { toAsesorCards, toFunnelColumns, toLoadedClienteCards } from "../mappers/funnelDto.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { Prospect } from "../models/Prospect.js";
import {
  FUNNEL_ASESOR_COLUMN,
  FUNNEL_LAST_MESSAGE_STAGES,
  FUNNEL_LOADED_CLIENTS_COLUMN,
  FUNNEL_LOST_REASONS,
  FUNNEL_LOST_STAGE,
  FUNNEL_PLACED_STAGE,
  FUNNEL_PROSPECT_STAGES
} from "../shared/funnel.constants.js";
import { AUTO_BLOCK_NOTICE_WINDOW_MS, MAX_FUNNEL_ITEMS_PER_STAGE } from "../shared/limits.constants.js";
import { PROSPECT_AWAITING_CONFIRMATION } from "../shared/prospect.constants.js";
import type { AutoBlockNotice } from "../types/autoBlockNotice.types.js";
import type { NowInput } from "../types/date.types.js";
import type { FunnelBoardQuery, FunnelColumnRow, FunnelColumnsQueryInput, FunnelLeadLean, FunnelTab } from "../types/funnel.types.js";
import type {
  FunnelBoard,
  FunnelBoardReadInput,
  FunnelColumn,
  FunnelColumnRowsInput,
  FunnelTabCounts
} from "../types/funnelBoard.types.js";
import type {
  FunnelCountRow,
  FunnelLeadsAwaitingCountInput,
  FunnelLeadWaIdLean,
  FunnelLoadedClientsPipelineInput,
  LoadedClientsColumnRow
} from "../types/funnelCount.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { waIdListVariants } from "../utils/normalize.js";
import { readAttentionTab } from "./attentionPending.service.js";
import { readRecentAutoBlocks } from "./contactBlock.service.js";
import { readCardLastMessages, readCardSupport } from "./funnelCardSupport.service.js";
import {
  buildFunnelColumnsPipeline,
  buildLeadsAwaitingConfirmationCountPipeline,
  buildLoadedClientsAwaitingConfirmationCountPipeline,
  buildLoadedClientsColumnPipeline,
  buildLoadedClientsCountPipeline
} from "./funnelListPipeline.js";

/** Teléfonos de todas las tarjetas de esas filas, en su orden. */
function leadWaIds(input: FunnelColumnRowsInput): WaId[] {
  return input.rows.flatMap((row) => row.leads.map((lead) => lead.waId));
}

/** Teléfonos de las tarjetas que muestran el último mensaje: las de "Solicitud completa" y "Cita agendada" (spec-30). */
function lastMessageWaIds(input: FunnelColumnRowsInput): WaId[] {
  return leadWaIds({ rows: input.rows.filter((row) => FUNNEL_LAST_MESSAGE_STAGES.some((stage) => stage === row._id)) });
}

/**
 * Columnas de personas del embudo agrupadas por etapa o por motivo, en el orden de `keys`; las tarjetas de las dos
 * columnas de spec-30 llevan su último mensaje (en paralelo con los datos de apoyo).
 */
async function readLeadColumns(input: FunnelColumnsQueryInput): Promise<FunnelColumn[]> {
  const { stages, groupBy, keys } = input;
  const rows = await FunnelLead.aggregate<FunnelColumnRow>(buildFunnelColumnsPipeline({ stages, groupBy }));
  const [support, lastMessageByWaId] = await Promise.all([
    readCardSupport({ waIds: leadWaIds({ rows }) }),
    readCardLastMessages({ waIds: lastMessageWaIds({ rows }) })
  ]);
  return toFunnelColumns({ rows, keys, support, lastMessageByWaId });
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

/**
 * Pestaña "Atención personalizada" (WD, P2: apartado propio para saber a quién atender; spec-14 A4a/A6b): primero las
 * que tienen mensajes sin responder (la espera más vieja primero), luego las de actividad más reciente, hasta el tope;
 * cada una con su solicitud y sus pendientes, cruzada con el embudo para mostrar su etapa si tiene. `count` es el total.
 */
async function readAsesorColumn(input: FunnelBoardReadInput): Promise<FunnelColumn> {
  const { conversations: all, pendingByWaId } = input.attentionTab;
  const conversations = all.slice(0, MAX_FUNNEL_ITEMS_PER_STAGE);
  const waIds = conversations.map((conversation) => conversation.waId);
  const [leads, support] = await Promise.all([
    FunnelLead.find({ waId: { $in: waIds } }).lean<FunnelLeadLean[]>(),
    readCardSupport({ waIds })
  ]);
  return { key: FUNNEL_ASESOR_COLUMN, count: all.length, cards: toAsesorCards({ conversations, leads, support, pendingByWaId }) };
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
 * Crédito colocado: cada persona cuenta una vez. "Atención personalizada" cuenta las que tienen mensajes sin responder
 * (spec-14 A6b).
 */
async function countTabs(input: FunnelBoardReadInput): Promise<FunnelTabCounts> {
  const [prospectos, perdidos, placed, loaded] = await Promise.all([
    FunnelLead.countDocuments({ stage: { $in: [...FUNNEL_PROSPECT_STAGES] } }),
    FunnelLead.countDocuments({ stage: FUNNEL_LOST_STAGE }),
    FunnelLead.countDocuments({ stage: FUNNEL_PLACED_STAGE }),
    countLoadedClientsNotPlaced()
  ]);
  return { prospectos, perdidos, clientes: placed + loaded, asesor: input.attentionTab.pendingByWaId.size };
}

/** Cuántas personas de esas etapas tienen su solicitud POR_CONFIRMAR (spec-36), en una sola consulta y sin el tope. */
async function countLeadsAwaitingConfirmation(input: FunnelLeadsAwaitingCountInput): Promise<number> {
  const pipeline = buildLeadsAwaitingConfirmationCountPipeline({ stages: input.stages, prospectsCollection: Prospect.collection.name });
  const [row] = await FunnelLead.aggregate<FunnelCountRow>(pipeline);
  return row?.count ?? 0;
}

/** Cuántos clientes cargados (sin los de Crédito colocado) tienen su solicitud POR_CONFIRMAR (spec-36). */
async function countLoadedClientsAwaitingConfirmation(): Promise<number> {
  const pipeline = buildLoadedClientsAwaitingConfirmationCountPipeline({
    ...loadedClientsPipelineInput(),
    prospectsCollection: Prospect.collection.name
  });
  const [row] = await ClienteCredito.aggregate<FunnelCountRow>(pipeline);
  return row?.count ?? 0;
}

/**
 * Cuántas solicitudes de "Atención personalizada" (todas, no solo las que se muestran) están POR_CONFIRMAR (spec-36),
 * sin las de quien está en Perdido (esas tarjetas no llevan la marca).
 */
async function countAttentionAwaitingConfirmation(input: FunnelBoardReadInput): Promise<number> {
  const waIds = input.attentionTab.conversations.map((conversation) => conversation.waId);
  if (waIds.length === 0) return 0;
  const lost = await FunnelLead.find({ waId: { $in: waIds }, stage: FUNNEL_LOST_STAGE }, { waId: 1, _id: 0 }).lean<FunnelLeadWaIdLean[]>();
  return Prospect.countDocuments({
    waId: { $in: waIds, $nin: lost.map((lead) => lead.waId) },
    outcome: PROSPECT_AWAITING_CONFIRMATION
  });
}

/** Pestaña "Clientes": Crédito colocado y los clientes cargados que van "Por confirmar" (cada persona una vez). */
async function countClientsAwaitingConfirmation(): Promise<number> {
  const [placed, loaded] = await Promise.all([
    countLeadsAwaitingConfirmation({ stages: [FUNNEL_PLACED_STAGE] }),
    countLoadedClientsAwaitingConfirmation()
  ]);
  return placed + loaded;
}

/**
 * "N por confirmar" de cada pestaña (spec-36): las tarjetas que llevarían la marca, con el mismo alcance que la vista y
 * sin el tope por columna. En Perdidos ninguna la lleva.
 */
const PENDING_CONFIRMATION_COUNTERS: Readonly<Record<FunnelTab, (input: FunnelBoardReadInput) => Promise<number>>> = {
  prospectos: () => countLeadsAwaitingConfirmation({ stages: FUNNEL_PROSPECT_STAGES }),
  perdidos: () => Promise.resolve(0),
  clientes: countClientsAwaitingConfirmation,
  asesor: countAttentionAwaitingConfirmation
};

/** Cómo se lee cada pestaña (solo la de atención usa la pestaña ya leída). */
const BOARD_READERS: Readonly<Record<FunnelTab, (input: FunnelBoardReadInput) => Promise<FunnelColumn[]>>> = {
  prospectos: () => readLeadColumns({ stages: FUNNEL_PROSPECT_STAGES, groupBy: "stage", keys: FUNNEL_PROSPECT_STAGES }),
  perdidos: () => readLeadColumns({ stages: [FUNNEL_LOST_STAGE], groupBy: "lostReason", keys: FUNNEL_LOST_REASONS }),
  clientes: readClientsColumns,
  asesor: async (input) => [await readAsesorColumn(input)]
};

/**
 * El aviso de morosos detectados (spec-35): los contactos que la detección bloqueó en los últimos 7 días y siguen
 * bloqueados, y los desbloqueados a mano que solo marcó para atención (WD 2026-12-10), cada uno con lo que hizo y su
 * tarjeta del tablero (con su persona del embudo si la tiene), y cuántos son.
 */
export async function getAutoBlockNotice(input: NowInput): Promise<AutoBlockNotice> {
  const since = new Date(input.now.getTime() - AUTO_BLOCK_NOTICE_WINDOW_MS);
  const { blocks, total } = await readRecentAutoBlocks({ since });
  const waIds = blocks.map((block) => block.waId);
  const [leads, support] = await Promise.all([
    FunnelLead.find({ waId: { $in: waIdListVariants({ waIds }) } }).lean<FunnelLeadLean[]>(),
    readCardSupport({ waIds })
  ]);
  return { total, items: toAutoBlockNoticeItems({ blocks, leads, support }) };
}

/**
 * Las columnas de una pestaña del tablero (cada una con su conteo total y sus primeras tarjetas), el contador de cada
 * pestaña y cuántas tarjetas de la pestaña van "Por confirmar" (spec-36).
 */
export async function getFunnelBoard(input: FunnelBoardQuery): Promise<FunnelBoard> {
  const readInput = { attentionTab: await readAttentionTab({ now: new Date() }) };
  const [columns, tabCounts, pendingConfirmationCount] = await Promise.all([
    BOARD_READERS[input.tab](readInput),
    countTabs(readInput),
    PENDING_CONFIRMATION_COUNTERS[input.tab](readInput)
  ]);
  return { columns, tabCounts, pendingConfirmationCount };
}
