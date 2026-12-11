// Formas del tablero del embudo (spec-14 tarea A): lee lo que manda el panel (query, body e id de conversación, con
// Zod, §17) y arma lo que responde (columnas con quién las mueve, tarjetas con su prospecto (con su ciudad y zona de
// cobertura y el punto de su negocio, spec-32), campaña, id de su conversación, etapas permitidas, quién mandó el
// último mensaje (spec-30), su bloqueo y su marca de atención (spec-35) y, en la pestaña de atención, su solicitud;
// ficha con historial, "Datos del prospecto" y conversación: ids en texto y fechas en ISO, §3). Puro.
import { FunnelError } from "../errors/FunnelErrores.js";
import { funnelBoardQuerySchema, funnelConversationParamsSchema, funnelMoveBodySchema } from "../schemas/funnel.schema.js";
import type { ConversationIdInput, ConversationIdParamsInput } from "../types/attention.types.js";
import type { FunnelBoardQuery, FunnelBoardQueryInput, FunnelMoveBody, FunnelMoveBodyInput } from "../types/funnel.types.js";
import type {
  AsesorCardsInput,
  ConversationRefsInput,
  FunnelBoardDto,
  FunnelBoardDtoInput,
  FunnelCard,
  FunnelCardDto,
  FunnelCardDtoInput,
  FunnelCardInput,
  FunnelCardLeadFieldsDto,
  FunnelCardLeadFieldsInput,
  FunnelColumn,
  FunnelColumnsInput,
  FunnelLastMessageDto,
  FunnelLastMessageDtoInput,
  FunnelLastMessageLean,
  FunnelLastMessageRowsInput,
  FunnelLastMessageSender,
  FunnelLeadDetailDto,
  FunnelLeadDetailDtoInput,
  FunnelProspectDetailDto,
  FunnelProspectDetailInput,
  FunnelProspectSummariesInput,
  FunnelProspectSummaryLean,
  FunnelStageChangeDto,
  FunnelStageChangeDtoInput,
  LoadedClienteCardsInput,
  ProspectCityNamesInput
} from "../types/funnelBoard.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { toAttentionCardDto } from "./attentionCardDto.mapper.js";
import { toChangeActorDto } from "./changeActor.mapper.js";
import {
  activeBlockOf,
  blockAttentionOf,
  toContactBlockAttentionDto,
  toContactBlockChangeDto,
  toContactBlockDto
} from "./contactBlock.mapper.js";
import { toConversationDto } from "./conversationDto.mapper.js";
import { cityNameOf } from "./coverageNames.mapper.js";
import { toCoverageDetailDto } from "./funnelCoverage.mapper.js";
import { creditContactOf } from "./credit.mapper.js";
import { toMetaEventDto } from "./metaEvents.mapper.js";
import { allowedManualMoves, isStaleInStage, movedByForColumn } from "./funnel.mapper.js";
import {
  toFunnelApplicationDto,
  toFunnelPlacedDto,
  toFunnelProspectAnswersDto,
  toPendingConfirmationDto
} from "./funnelDetail.mapper.js";

/** Query de la lista del tablero; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo." (sin detalles). */
export function toFunnelBoardQuery(input: FunnelBoardQueryInput): FunnelBoardQuery {
  const parsed = funnelBoardQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new FunnelError({ funnelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Body de "Mover a…"; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo." (sin detalles). */
export function toFunnelMoveBody(input: FunnelMoveBodyInput): FunnelMoveBody {
  const parsed = funnelMoveBodySchema.safeParse(input.body);
  if (!parsed.success) throw new FunnelError({ funnelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/**
 * Parámetros de las rutas por conversación ("Atendido" y el detalle); si el id no es de Mongo → 400 "Revisa los datos
 * e intenta de nuevo." (sin detalles).
 */
export function toConversationIdParams(input: ConversationIdParamsInput): ConversationIdInput {
  const parsed = funnelConversationParamsSchema.safeParse(input.params);
  if (!parsed.success) throw new FunnelError({ funnelCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Una tarjeta con su prospecto (si lo fue) y su última campaña (si llegó por una). */
export function toFunnelCard(input: FunnelCardInput): FunnelCard {
  const { lead, waId, support } = input;
  return {
    lead,
    waId,
    prospect: support.prospectsByWaId.get(waId) ?? null,
    campaignKeyword: support.campaignByWaId.get(waId) ?? null,
    conversationId: support.conversationIdByWaId.get(waId) ?? null,
    cityName: support.cityNameByWaId.get(waId) ?? null,
    coverage: support.coverageByWaId.get(waId) ?? null,
    conversation: null,
    pending: null,
    creditContact: creditContactOf({ contacts: support.creditContactByWaId, waId }),
    block: activeBlockOf({ blocks: support.blockByWaId, waId }),
    blockAttention: blockAttentionOf({ blocks: support.blockByWaId, waId }),
    lastUserInteractionAt: support.lastUserInteractionByWaId.get(waId) ?? null,
    lastMessage: null
  };
}

/**
 * Las columnas en el orden pedido, con su conteo y sus tarjetas. Una columna sin personas sale vacía, con 0. Cada
 * tarjeta lleva su último mensaje si está en `lastMessageByWaId` (spec-30).
 */
export function toFunnelColumns(input: FunnelColumnsInput): FunnelColumn[] {
  const { rows, keys, support, lastMessageByWaId } = input;
  return keys.map((key) => {
    const row = rows.find((candidate) => candidate._id === key);
    const cards = (row?.leads ?? []).map((lead) => ({
      ...toFunnelCard({ lead, waId: lead.waId, support }),
      lastMessage: lastMessageByWaId.get(lead.waId) ?? null
    }));
    return { key, count: row?.count ?? 0, cards };
  });
}

/** El último mensaje leído de cada teléfono (spec-30), por teléfono. */
export function toLastMessagesByWaId(input: FunnelLastMessageRowsInput): ReadonlyMap<WaId, FunnelLastMessageLean> {
  return new Map(input.rows.map((row) => [row.waId, { direction: row.direction, at: row.at }]));
}

/** Quién manda según la dirección guardada del mensaje: entrante → el cliente; saliente (bot, plantilla o equipo) → nosotros. */
const SENDER_BY_DIRECTION: Readonly<Record<FunnelLastMessageLean["direction"], FunnelLastMessageSender>> = {
  incoming: "CLIENT",
  outgoing: "US"
};

/** El último mensaje para el panel (spec-30): quién lo mandó y cuándo, en ISO. */
export function toLastMessageDto(input: FunnelLastMessageDtoInput): FunnelLastMessageDto {
  const { lastMessage } = input;
  return { from: SENDER_BY_DIRECTION[lastMessage.direction], at: lastMessage.at.toISOString() };
}

/** Cada prospecto leído, por teléfono. */
export function toProspectsByWaId(input: FunnelProspectSummariesInput): ReadonlyMap<WaId, FunnelProspectSummaryLean> {
  return new Map(input.rows.map((row) => [row.waId, row]));
}

/** El nombre de la ciudad de cada prospecto leído (del catálogo o la de "Otro"), por teléfono; sin ciudad no aparece. */
export function toCityNamesByWaId(input: ProspectCityNamesInput): ReadonlyMap<WaId, string> {
  const { prospects, names } = input;
  return new Map(
    prospects.flatMap((prospect) => {
      const cityName = cityNameOf({ place: prospect, names });
      return cityName ? [[prospect.waId, cityName] as const] : [];
    })
  );
}

/** El id (en texto) de cada conversación leída, por teléfono. */
export function toConversationIdsByWaId(input: ConversationRefsInput): ReadonlyMap<WaId, string> {
  return new Map(input.rows.map((row) => [row.waId, String(row._id)]));
}

/** El último mensaje del cliente de cada conversación leída (spec-36); la que no tiene fecha no entra. */
export function toLastUserInteractionsByWaId(input: ConversationRefsInput): ReadonlyMap<WaId, Date> {
  return new Map(input.rows.flatMap((row) => (row.lastUserInteractionAt ? [[row.waId, row.lastUserInteractionAt] as const] : [])));
}

/** Tarjetas de los clientes cargados: no están en el embudo (sin etapa) y el nombre vive en Créditos. */
export function toLoadedClienteCards(input: LoadedClienteCardsInput): FunnelCard[] {
  const { clientes, support } = input;
  return clientes.map((cliente) => toFunnelCard({ lead: null, waId: cliente.waId, support }));
}

/**
 * Tarjetas de la pestaña "Atención personalizada": cada conversación con su solicitud, sus mensajes sin responder (si
 * tiene, spec-14 A6b) y su persona del embudo si la tiene (los clientes no).
 */
export function toAsesorCards(input: AsesorCardsInput): FunnelCard[] {
  const { conversations, leads, support, pendingByWaId } = input;
  const leadsByWaId = new Map(leads.map((lead) => [lead.waId, lead]));
  return conversations.map((conversation) => ({
    ...toFunnelCard({ lead: leadsByWaId.get(conversation.waId) ?? null, waId: conversation.waId, support }),
    conversation,
    pending: pendingByWaId.get(conversation.waId) ?? null
  }));
}

/** Detalle de quien nunca fue prospecto: nada contestado. */
const NO_PROSPECT_DETAIL: FunnelProspectDetailDto = {
  amount: null,
  termWeeks: null,
  cityName: null,
  businessDescription: null,
  coverageKind: null,
  step: null,
  visitDate: null,
  coverageCityName: null,
  coverageZoneName: null,
  businessLocation: null
};

/** Lo que va de la persona del embudo en la tarjeta de quien no está en él: sin etapa, sin fecha, nunca atorada y sin movimientos. */
const NO_LEAD_FIELDS: FunnelCardLeadFieldsDto = {
  leadId: null,
  stage: null,
  lostReason: null,
  stageEnteredAt: null,
  stale: false,
  allowedMoves: []
};

/**
 * Detalle del prospecto para la tarjeta y la ficha; `null` lo que aún no contesta (todo, si nunca fue prospecto). Con
 * su ciudad y zona de cobertura y el punto de su negocio (spec-32; solo `lat` y `lng`).
 */
export function toFunnelProspectDetailDto(input: FunnelProspectDetailInput): FunnelProspectDetailDto {
  const { prospect, cityName, coverage } = input;
  if (!prospect) return NO_PROSPECT_DETAIL;
  return {
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    cityName,
    businessDescription: prospect.businessDescription ?? null,
    coverageKind: prospect.coverageKind ?? null,
    step: prospect.step,
    visitDate: prospect.visitDate ?? null,
    ...toCoverageDetailDto({ prospect, coverage })
  };
}

/**
 * Lo que va de la persona del embudo en la tarjeta: id y fecha en texto, su etapa y motivo, si está atorada y las
 * etapas a las que el panel la puede mover (la regla del servidor, `allowedManualMoves`; ninguna si está bloqueada,
 * spec-35: primero se desbloquea).
 */
function toCardLeadFieldsDto(input: FunnelCardLeadFieldsInput): FunnelCardLeadFieldsDto {
  const { lead, blocked, now } = input;
  if (!lead) return NO_LEAD_FIELDS;
  return {
    leadId: String(lead._id),
    stage: lead.stage,
    lostReason: lead.lostReason ?? null,
    stageEnteredAt: lead.stageEnteredAt.toISOString(),
    stale: isStaleInStage({ stageEnteredAt: lead.stageEnteredAt, now }),
    allowedMoves: blocked ? [] : allowedManualMoves({ lead })
  };
}

/**
 * Tarjeta como la recibe el panel: lo de su persona del embudo, su nombre, su última campaña, su detalle de prospecto,
 * su bloqueo para el sello rojo y su marca de atención (spec-35) y su marca "Por confirmar" (spec-36).
 */
export function toFunnelCardDto(input: FunnelCardDtoInput): FunnelCardDto {
  const { card, now, withPendingMessages } = input;
  const { lead, prospect, block } = card;
  return {
    ...toCardLeadFieldsDto({ lead, blocked: block !== null, now }),
    conversationId: card.conversationId,
    waId: card.waId,
    displayName: prospect?.fullName ?? null,
    creditName: card.creditContact?.creditName ?? null,
    campaignKeyword: card.campaignKeyword,
    prospect: toFunnelProspectDetailDto({ prospect, cityName: card.cityName, coverage: card.coverage }),
    attention: card.conversation ? toAttentionCardDto({ conversation: card.conversation, pending: card.pending, withMessages: withPendingMessages }) : null,
    lastMessage: card.lastMessage ? toLastMessageDto({ lastMessage: card.lastMessage }) : null,
    block: block ? toContactBlockDto({ block }) : null,
    blockAttention: card.blockAttention ? toContactBlockAttentionDto({ at: card.blockAttention }) : null,
    pendingConfirmation: toPendingConfirmationDto({ card })
  };
}

/**
 * Respuesta de la lista del tablero: la pestaña, el contador de cada pestaña, cuántas tarjetas van "Por confirmar"
 * (spec-36) y sus columnas (con quién las mueve).
 */
export function toFunnelBoardDto(input: FunnelBoardDtoInput): FunnelBoardDto {
  const { tab, board, now } = input;
  return {
    tab,
    tabCounts: board.tabCounts,
    pendingConfirmationCount: board.pendingConfirmationCount,
    columns: board.columns.map((column) => ({
      key: column.key,
      count: column.count,
      movedBy: movedByForColumn({ key: column.key }),
      items: column.cards.map((card) => toFunnelCardDto({ card, now, withPendingMessages: false }))
    }))
  };
}

/** Un cambio del historial como lo recibe el panel; el usuario solo existe si lo movió el panel. */
export function toFunnelStageChangeDto(input: FunnelStageChangeDtoInput): FunnelStageChangeDto {
  const { change } = input;
  return {
    from: change.from ?? null,
    to: change.to,
    lostReason: change.lostReason ?? null,
    actor: toChangeActorDto({ actor: change.actor }),
    at: change.at.toISOString()
  };
}

/**
 * Respuesta de la ficha: la tarjeta, su historial (lo más reciente primero), "Datos del prospecto" y su solicitud
 * (spec-31, con la hora de su último mensaje para el aviso de 24 h; los dos `null` si nunca fue prospecto), el monto y
 * la frecuencia de cuando se colocó (spec-46; `null` si nunca), su conversación para el chat (`null` si no ha
 * escrito; con el sello si está bloqueada), sus eventos a Meta (spec-17 C1b; `[]` si no hay) y sus bloqueos y
 * desbloqueos (spec-35; `[]` si nunca se bloqueó).
 */
export function toFunnelLeadDetailDto(input: FunnelLeadDetailDtoInput): FunnelLeadDetailDto {
  const { detail, now } = input;
  const { answers, application, conversation } = detail;
  const { creditContact, block } = detail.card;
  return {
    card: toFunnelCardDto({ card: detail.card, now, withPendingMessages: true }),
    history: detail.history.map((change) => toFunnelStageChangeDto({ change })),
    answers: answers ? toFunnelProspectAnswersDto({ answers }) : null,
    application: application
      ? toFunnelApplicationDto({
          application,
          lastUserInteractionAt: conversation?.lastUserInteractionAt,
          leadStage: detail.card.lead?.stage ?? null
        })
      : null,
    placed: toFunnelPlacedDto({ lead: detail.card.lead }),
    conversation: conversation ? toConversationDto({ conversation, creditContact, block }) : null,
    metaEvents: detail.metaEvents.map((event) => toMetaEventDto({ event })),
    blockHistory: detail.blockHistory.map((change) => toContactBlockChangeDto({ change }))
  };
}
