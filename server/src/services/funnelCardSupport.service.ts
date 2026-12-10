// Datos de apoyo de las tarjetas del embudo (spec-14 A2a, A5a y A6c; spec-16): de varios teléfonos a la vez, su
// prospecto (con el nombre de su ciudad y su ciudad y zona de cobertura, spec-32), su última campaña, el id de su
// conversación y su último mensaje del cliente (para la marca "Por confirmar", spec-36), su crédito y su bloqueo
// activo o su marca de atención (spec-35). Lo usan el tablero y la ficha; vive aparte para que ninguno importe del
// otro (sin ciclos). Solo lee, en paralelo; las zonas y los nombres de las ciudades, después (una vez cada uno por
// tablero). Aparte, el último mensaje de las tarjetas que lo muestran (spec-30), solo para el tablero.
import { toBlocksByWaId } from "../mappers/contactBlock.mapper.js";
import {
  toCityNamesByWaId,
  toConversationIdsByWaId,
  toLastMessagesByWaId,
  toLastUserInteractionsByWaId,
  toProspectsByWaId
} from "../mappers/funnelDto.mapper.js";
import { circlePlacesOf, matchedCircleIdsOf, toCoverageZonesByWaId } from "../mappers/funnelCoverage.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { CoverageCircle } from "../models/CoverageCircle.js";
import { Prospect } from "../models/Prospect.js";
import type {
  ConversationRefLean,
  FunnelCardSupport,
  FunnelCoverageCircleLean,
  FunnelLastMessageLean,
  FunnelMatchedCirclesInput,
  FunnelLastMessageRow,
  FunnelProspectSummaryLean,
  FunnelWaIdsInput
} from "../types/funnelBoard.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { findCampaignDisplayByWaId } from "./campaignTouch.service.js";
import { readCardBlocks } from "./contactBlock.service.js";
import { findCoverageNames } from "./coverageNames.service.js";
import { readCreditNamesByWaId } from "./credit.service.js";
import { buildFunnelLastMessagePipeline } from "./funnelListPipeline.js";

/**
 * Campos del prospecto que muestra la tarjeta (ni fotos, ni comprobante); la ciudad y a qué se dedica son de la línea
 * de la tarjeta (spec-14 A6c); la zona donde cayó y el punto de su negocio, de su línea de cobertura (spec-32).
 */
const PROSPECT_SUMMARY_PROJECTION = {
  waId: 1,
  outcome: 1,
  fullName: 1,
  amount: 1,
  termWeeks: 1,
  coverageKind: 1,
  step: 1,
  visitDate: 1,
  cityId: 1,
  otherCityText: 1,
  businessDescription: 1,
  matchedCircleId: 1,
  location: 1,
  _id: 0
} as const;

/**
 * Las zonas de cobertura donde cayeron esos prospectos (spec-32), en una sola consulta para todo el tablero: solo su
 * nombre y su ciudad, por id y sin filtrar las desactivadas. Sin zonas no consulta nada.
 */
async function readMatchedCircles(input: FunnelMatchedCirclesInput): Promise<FunnelCoverageCircleLean[]> {
  const ids = matchedCircleIdsOf(input);
  if (ids.length === 0) return [];
  return CoverageCircle.find({ _id: { $in: ids } }, { name: 1, cityId: 1 }).lean<FunnelCoverageCircleLean[]>();
}

/**
 * Datos de apoyo de las tarjetas de esos teléfonos: su prospecto (con el nombre de su ciudad y su ciudad y zona de
 * cobertura, spec-32, que se leen después; y su desenlace, spec-36), su última campaña, el id de su conversación (para
 * abrir la ficha de quien no está en el embudo) y su último mensaje del cliente (spec-36), su crédito (spec-16) y su
 * bloqueo activo o su marca de atención (spec-35).
 */
export async function readCardSupport(input: FunnelWaIdsInput): Promise<FunnelCardSupport> {
  const waIds = [...input.waIds];
  const [prospects, campaignByWaId, conversations, creditContactByWaId, blocks] = await Promise.all([
    Prospect.find({ waId: { $in: waIds } }, PROSPECT_SUMMARY_PROJECTION).lean<FunnelProspectSummaryLean[]>(),
    findCampaignDisplayByWaId({ waIds }),
    Conversation.find({ waId: { $in: waIds } }, { _id: 1, waId: 1, lastUserInteractionAt: 1 }).lean<ConversationRefLean[]>(),
    readCreditNamesByWaId({ waIds }),
    readCardBlocks({ waIds })
  ]);
  const circles = await readMatchedCircles({ prospects });
  const names = await findCoverageNames({ places: [...prospects, ...circlePlacesOf({ circles })] });
  return {
    prospectsByWaId: toProspectsByWaId({ rows: prospects }),
    cityNameByWaId: toCityNamesByWaId({ prospects, names }),
    coverageByWaId: toCoverageZonesByWaId({ prospects, circles, names }),
    campaignByWaId,
    conversationIdByWaId: toConversationIdsByWaId({ rows: conversations }),
    lastUserInteractionByWaId: toLastUserInteractionsByWaId({ rows: conversations }),
    creditContactByWaId,
    blockByWaId: toBlocksByWaId({ blocks })
  };
}

/**
 * El último mensaje (dirección y fecha) de esos teléfonos, en una sola consulta para todo el tablero (spec-30). Sin
 * teléfonos no consulta nada; uno sin mensajes no aparece.
 */
export async function readCardLastMessages(input: FunnelWaIdsInput): Promise<ReadonlyMap<WaId, FunnelLastMessageLean>> {
  if (input.waIds.length === 0) return new Map();
  const rows = await Conversation.aggregate<FunnelLastMessageRow>(buildFunnelLastMessagePipeline(input));
  return toLastMessagesByWaId({ rows });
}
