// Datos de apoyo de las tarjetas del embudo (spec-14 A2a y A5a): de varios teléfonos a la vez, su prospecto, su última
// campaña y el id de su conversación. Lo usan el tablero y la ficha; vive aparte para que ninguno importe del otro
// (sin ciclos). Solo lee, en paralelo.
import { toConversationIdsByWaId, toProspectsByWaId } from "../mappers/funnelDto.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { Prospect } from "../models/Prospect.js";
import type {
  ConversationRefLean,
  FunnelCardSupport,
  FunnelProspectSummaryLean,
  FunnelWaIdsInput
} from "../types/funnelBoard.types.js";
import { findCampaignDisplayByWaId } from "./campaignTouch.service.js";

/** Campos del prospecto que muestra la tarjeta (proyección mínima: ni fotos, ni comprobante, ni ubicación). */
const PROSPECT_SUMMARY_PROJECTION = { waId: 1, fullName: 1, amount: 1, termWeeks: 1, coverageKind: 1, step: 1, visitDate: 1, _id: 0 } as const;

/**
 * Datos de apoyo de las tarjetas de esos teléfonos: su prospecto, su última campaña y el id de su conversación (para
 * abrir la ficha de quien no está en el embudo).
 */
export async function readCardSupport(input: FunnelWaIdsInput): Promise<FunnelCardSupport> {
  const waIds = [...input.waIds];
  const [prospects, campaignByWaId, conversations] = await Promise.all([
    Prospect.find({ waId: { $in: waIds } }, PROSPECT_SUMMARY_PROJECTION).lean<FunnelProspectSummaryLean[]>(),
    findCampaignDisplayByWaId({ waIds }),
    Conversation.find({ waId: { $in: waIds } }, { _id: 1, waId: 1 }).lean<ConversationRefLean[]>()
  ]);
  return {
    prospectsByWaId: toProspectsByWaId({ rows: prospects }),
    campaignByWaId,
    conversationIdByWaId: toConversationIdsByWaId({ rows: conversations })
  };
}
