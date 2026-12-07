// Acceso a datos del origen de campaña de los prospectos (spec-03 tarea 0): registrar con qué palabra llegó y leer lo
// que se muestra de su última campaña (lo comparten el panel de solicitudes y el tablero del embudo, spec-14).
import { CampaignTouch } from "../models/CampaignTouch.js";
import type { WaId } from "../shared/whatsapp.types.js";
import type {
  CampaignDisplayLookupInput,
  CampaignKeywordDisplayText,
  CampaignTouchInput,
  CampaignTouchLastKeywordLean
} from "../types/campaign.types.js";
import { getCampaignKeywordDisplayTexts } from "./campaignKeyword.service.js";

/**
 * Registra que el prospecto `waId` llegó con la palabra `keyword`. Una sola operación atómica (§12): la primera vez
 * crea el documento con first = last; las siguientes conservan la primera palabra/fecha, actualizan la última y
 * suman 1 a `touchCount`. `keyword` ya viene normalizada del catálogo (no es texto crudo del cliente).
 */
export async function recordCampaignTouch(input: CampaignTouchInput): Promise<void> {
  const { waId, keyword } = input;
  const now = new Date();
  await CampaignTouch.findOneAndUpdate(
    { waId },
    {
      $setOnInsert: { firstKeyword: keyword, firstAt: now },
      $set: { lastKeyword: keyword, lastAt: now },
      $inc: { touchCount: 1 }
    },
    { upsert: true }
  );
}

/**
 * Lo que se muestra de la última campaña de cada teléfono: su frase (spec-13), buscada por la llave guardada; si no
 * está en el catálogo, la llave. Los teléfonos sin campaña no aparecen.
 */
export async function findCampaignDisplayByWaId(input: CampaignDisplayLookupInput): Promise<ReadonlyMap<WaId, CampaignKeywordDisplayText>> {
  const touches = await CampaignTouch.find({ waId: { $in: [...input.waIds] } }, { waId: 1, lastKeyword: 1 }).lean<
    CampaignTouchLastKeywordLean[]
  >();
  const displayTexts = await getCampaignKeywordDisplayTexts({ keywords: touches.map((touch) => touch.lastKeyword) });
  return new Map(touches.map((touch) => [touch.waId, displayTexts.get(touch.lastKeyword) ?? touch.lastKeyword]));
}
