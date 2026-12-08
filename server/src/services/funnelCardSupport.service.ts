// Datos de apoyo de las tarjetas del embudo (spec-14 A2a, A5a y A6c; spec-16): de varios teléfonos a la vez, su
// prospecto (con el nombre de su ciudad), su última campaña, el id de su conversación y su crédito. Lo usan el
// tablero y la ficha; vive aparte para que ninguno importe del otro (sin ciclos). Solo lee, en paralelo; los nombres
// de las ciudades, después.
import { toCityNamesByWaId, toConversationIdsByWaId, toProspectsByWaId } from "../mappers/funnelDto.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { Prospect } from "../models/Prospect.js";
import type {
  ConversationRefLean,
  FunnelCardSupport,
  FunnelProspectSummaryLean,
  FunnelWaIdsInput
} from "../types/funnelBoard.types.js";
import { findCampaignDisplayByWaId } from "./campaignTouch.service.js";
import { findCoverageNames } from "./coverageNames.service.js";
import { readCreditNamesByWaId } from "./credit.service.js";

/**
 * Campos del prospecto que muestra la tarjeta (proyección mínima: ni fotos, ni comprobante, ni ubicación); la ciudad y
 * a qué se dedica son de la línea de la tarjeta (spec-14 A6c).
 */
const PROSPECT_SUMMARY_PROJECTION = {
  waId: 1,
  fullName: 1,
  amount: 1,
  termWeeks: 1,
  coverageKind: 1,
  step: 1,
  visitDate: 1,
  cityId: 1,
  otherCityText: 1,
  businessDescription: 1,
  _id: 0
} as const;

/**
 * Datos de apoyo de las tarjetas de esos teléfonos: su prospecto (y el nombre de su ciudad, que se lee después), su
 * última campaña, el id de su conversación (para abrir la ficha de quien no está en el embudo) y su crédito (spec-16).
 */
export async function readCardSupport(input: FunnelWaIdsInput): Promise<FunnelCardSupport> {
  const waIds = [...input.waIds];
  const [prospects, campaignByWaId, conversations, creditContactByWaId] = await Promise.all([
    Prospect.find({ waId: { $in: waIds } }, PROSPECT_SUMMARY_PROJECTION).lean<FunnelProspectSummaryLean[]>(),
    findCampaignDisplayByWaId({ waIds }),
    Conversation.find({ waId: { $in: waIds } }, { _id: 1, waId: 1 }).lean<ConversationRefLean[]>(),
    readCreditNamesByWaId({ waIds })
  ]);
  const names = await findCoverageNames({ places: prospects });
  return {
    prospectsByWaId: toProspectsByWaId({ rows: prospects }),
    cityNameByWaId: toCityNamesByWaId({ prospects, names }),
    campaignByWaId,
    conversationIdByWaId: toConversationIdsByWaId({ rows: conversations }),
    creditContactByWaId
  };
}
