// Formas del tablero del embudo (spec-14 tarea A): lee lo que manda el panel (query y body, con Zod, §17) y arma lo
// que responde (columnas con quién las mueve, tarjetas con su prospecto, campaña y etapas permitidas, ficha e
// historial: ids en texto y fechas en ISO, §3). Puro.
import { FunnelError } from "../errors/FunnelErrores.js";
import { funnelBoardQuerySchema, funnelMoveBodySchema } from "../schemas/funnel.schema.js";
import type { WaId } from "../shared/whatsapp.types.js";
import type { FunnelBoardQuery, FunnelBoardQueryInput, FunnelMoveBody, FunnelMoveBodyInput } from "../types/funnel.types.js";
import type {
  AsesorCardsInput,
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
  FunnelLeadDetailDto,
  FunnelLeadDetailDtoInput,
  FunnelProspectDetailDto,
  FunnelProspectDetailInput,
  FunnelProspectSummariesInput,
  FunnelProspectSummaryLean,
  FunnelStageChangeDto,
  FunnelStageChangeDtoInput,
  LoadedClienteCardsInput
} from "../types/funnelBoard.types.js";
import { allowedManualMoves, isStaleInStage, movedByForColumn } from "./funnel.mapper.js";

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

/** Una tarjeta con su prospecto (si lo fue) y su última campaña (si llegó por una). */
export function toFunnelCard(input: FunnelCardInput): FunnelCard {
  const { lead, waId, support } = input;
  return {
    lead,
    waId,
    prospect: support.prospectsByWaId.get(waId) ?? null,
    campaignKeyword: support.campaignByWaId.get(waId) ?? null
  };
}

/** Las columnas en el orden pedido, con su conteo y sus tarjetas. Una columna sin personas sale vacía, con 0. */
export function toFunnelColumns(input: FunnelColumnsInput): FunnelColumn[] {
  const { rows, keys, support } = input;
  return keys.map((key) => {
    const row = rows.find((candidate) => candidate._id === key);
    const cards = (row?.leads ?? []).map((lead) => toFunnelCard({ lead, waId: lead.waId, support }));
    return { key, count: row?.count ?? 0, cards };
  });
}

/** Cada prospecto leído, por teléfono. */
export function toProspectsByWaId(input: FunnelProspectSummariesInput): ReadonlyMap<WaId, FunnelProspectSummaryLean> {
  return new Map(input.rows.map((row) => [row.waId, row]));
}

/** Tarjetas de los clientes cargados: no están en el embudo (sin etapa) y el nombre vive en Créditos. */
export function toLoadedClienteCards(input: LoadedClienteCardsInput): FunnelCard[] {
  const { clientes, support } = input;
  return clientes.map((cliente) => toFunnelCard({ lead: null, waId: cliente.waId, support }));
}

/** Tarjetas de las conversaciones con asesor, con su persona del embudo si la tienen (los clientes no). */
export function toAsesorCards(input: AsesorCardsInput): FunnelCard[] {
  const { conversations, leads, support } = input;
  const leadsByWaId = new Map(leads.map((lead) => [lead.waId, lead]));
  return conversations.map((conversation) =>
    toFunnelCard({ lead: leadsByWaId.get(conversation.waId) ?? null, waId: conversation.waId, support })
  );
}

/** Detalle de quien nunca fue prospecto: nada contestado. */
const NO_PROSPECT_DETAIL: FunnelProspectDetailDto = { amount: null, termWeeks: null, coverageKind: null, step: null, visitDate: null };

/** Lo que va de la persona del embudo en la tarjeta de quien no está en él: sin etapa, sin fecha, nunca atorada y sin movimientos. */
const NO_LEAD_FIELDS: FunnelCardLeadFieldsDto = {
  leadId: null,
  stage: null,
  lostReason: null,
  stageEnteredAt: null,
  stale: false,
  allowedMoves: []
};

/** Detalle del prospecto para la tarjeta y la ficha; `null` lo que aún no contesta (todo, si nunca fue prospecto). */
export function toFunnelProspectDetailDto(input: FunnelProspectDetailInput): FunnelProspectDetailDto {
  const { prospect } = input;
  if (!prospect) return NO_PROSPECT_DETAIL;
  return {
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    coverageKind: prospect.coverageKind ?? null,
    step: prospect.step,
    visitDate: prospect.visitDate ?? null
  };
}

/**
 * Lo que va de la persona del embudo en la tarjeta: id y fecha en texto, su etapa y motivo, si está atorada y las
 * etapas a las que el panel la puede mover (la regla del servidor, `allowedManualMoves`).
 */
function toCardLeadFieldsDto(input: FunnelCardLeadFieldsInput): FunnelCardLeadFieldsDto {
  const { lead, now } = input;
  if (!lead) return NO_LEAD_FIELDS;
  return {
    leadId: String(lead._id),
    stage: lead.stage,
    lostReason: lead.lostReason ?? null,
    stageEnteredAt: lead.stageEnteredAt.toISOString(),
    stale: isStaleInStage({ stageEnteredAt: lead.stageEnteredAt, now }),
    allowedMoves: allowedManualMoves({ lead })
  };
}

/** Tarjeta como la recibe el panel: lo de su persona del embudo, su nombre, su última campaña y su detalle de prospecto. */
export function toFunnelCardDto(input: FunnelCardDtoInput): FunnelCardDto {
  const { card, now } = input;
  const { lead, prospect } = card;
  return {
    ...toCardLeadFieldsDto({ lead, now }),
    waId: card.waId,
    displayName: prospect?.fullName ?? null,
    campaignKeyword: card.campaignKeyword,
    prospect: toFunnelProspectDetailDto({ prospect })
  };
}

/** Respuesta de la lista del tablero: la pestaña, el contador de cada pestaña y sus columnas (con quién las mueve). */
export function toFunnelBoardDto(input: FunnelBoardDtoInput): FunnelBoardDto {
  const { tab, board, now } = input;
  return {
    tab,
    tabCounts: board.tabCounts,
    columns: board.columns.map((column) => ({
      key: column.key,
      count: column.count,
      movedBy: movedByForColumn({ key: column.key }),
      items: column.cards.map((card) => toFunnelCardDto({ card, now }))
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
    actor: { kind: change.actor.kind, username: change.actor.username ?? null },
    at: change.at.toISOString()
  };
}

/** Respuesta de la ficha: la tarjeta y su historial (lo más reciente primero). */
export function toFunnelLeadDetailDto(input: FunnelLeadDetailDtoInput): FunnelLeadDetailDto {
  const { detail, now } = input;
  return {
    card: toFunnelCardDto({ card: detail.card, now }),
    history: detail.history.map((change) => toFunnelStageChangeDto({ change }))
  };
}
