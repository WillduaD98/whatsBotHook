// Acceso a datos del clic del anuncio (spec-14 tarea A): guarda el `ctwa_clid` del primer y del último mensaje que
// llegó de un anuncio. No se manda a ningún lado (eso es la tarea C). Ni el clid ni el teléfono van a los logs.
import { AdReferral } from "../models/AdReferral.js";
import type { AdReferralAttemptInput, AdReferralInput } from "../types/funnel.types.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("ad-referral");

/**
 * Registra el clic del anuncio en una sola operación atómica (§12): la primera vez crea el documento con primero =
 * último; las siguientes conservan el primero y actualizan el último.
 */
export async function recordAdReferral(input: AdReferralInput): Promise<void> {
  const { waId, ctwaClid } = input;
  const now = new Date();
  await AdReferral.updateOne(
    { waId },
    { $setOnInsert: { firstCtwaClid: ctwaClid, firstAt: now }, $set: { lastCtwaClid: ctwaClid, lastAt: now } },
    { upsert: true }
  );
}

/**
 * Registra el clic si el mensaje vino de un anuncio. Guardarlo no puede tumbar la atención: si falla, se loguea solo
 * el `messageId` y se sigue.
 */
export async function recordAdReferralSafely(input: AdReferralAttemptInput): Promise<void> {
  const { waId, ctwaClid, messageId } = input;
  if (ctwaClid === null) return;
  try {
    await recordAdReferral({ waId, ctwaClid });
  } catch {
    log.warn("No se registró el clic del anuncio; se sigue procesando", { messageId });
  }
}
