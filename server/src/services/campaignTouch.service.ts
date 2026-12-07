// Acceso a datos del origen de campaña de los prospectos (spec-03 tarea 0).
import { CampaignTouch } from "../models/CampaignTouch.js";
import type { CampaignTouchInput } from "../types/campaign.types.js";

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
