// Barrido periódico del aviso de fotos del negocio (spec-20): cada `PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS` busca a los
// prospectos que van en fotos con 1 o 2, cuya última foto llegó hace al menos `PROSPECT_PHOTOS_NOTICE_DELAY_MS`, y les
// manda "Recibí N de 3 fotos. Te falta …" una sola vez por conteo (reclamo atómico; si llega otra foto, se vuelve a
// avisar 1 minuto después). Sin `setTimeout`: un reinicio no pierde avisos. Sale del número por defecto, como C2. Un
// aviso o una pasada que fallan solo se loguean, sin PII: nunca tumban el bot.
import cron from "node-cron";
import { sendTextAndLog } from "../flows/_shared.js";
import { buildPhotosNoticeText } from "../mappers/prospectApplicationMessages.mapper.js";
import { PROSPECT_PHOTOS_NOTICE_DELAY_MS, PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS } from "../shared/limits.constants.js";
import type { ProspectPhotosNoticeClaimInput } from "../types/prospectApplication.types.js";
import { momentBefore } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { claimPhotosNotice, findPhotosNoticeCandidates } from "./prospect.service.js";

const log = createLogger("prospect-photos-sweep");

/** Expresión de node-cron con segundos (6 campos): cada `PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS` segundos. */
const PROSPECT_PHOTOS_SWEEP_CRON_EXPRESSION = `*/${PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS} * * * * *`;

/**
 * Reclama y manda el aviso de un prospecto. `true` si este reclamo ganó y el aviso salió. Si Meta lo rechaza, el
 * reclamo ya quedó (no se reintenta) y se loguea sin PII.
 */
async function noticeProspect(input: ProspectPhotosNoticeClaimInput): Promise<boolean> {
  const claimed = await claimPhotosNotice(input);
  if (!claimed) return false;
  try {
    await sendTextAndLog({ waId: claimed.waId, text: buildPhotosNoticeText({ received: claimed.businessPhotos.length }) });
    return true;
  } catch (error: unknown) {
    log.warn("No se pudo mandar el aviso de fotos faltantes", { error: toSafeErrorFields(error) });
    return false;
  }
}

/** Una pasada: avisa a cada prospecto que toca y loguea cuántos (solo el número). */
async function sweepPhotosNotices(): Promise<void> {
  const cutoff = momentBefore({ now: new Date(), ms: PROSPECT_PHOTOS_NOTICE_DELAY_MS });
  const candidates = await findPhotosNoticeCandidates({ cutoff });
  const sent = await Promise.all(candidates.map((candidate) => noticeProspect({ prospectId: candidate._id, cutoff })));
  const count = sent.filter(Boolean).length;
  if (count > 0) log.info("Avisos de fotos faltantes enviados", { count });
}

/** Una pasada que no tumba nada: si falla, se loguea sin datos personales y la siguiente lo vuelve a intentar. */
async function sweepSafely(): Promise<void> {
  try {
    await sweepPhotosNotices();
  } catch (error: unknown) {
    log.error("Falló el barrido del aviso de fotos", { error: toSafeErrorFields(error) });
  }
}

/**
 * Arranca el barrido: una primera pasada (si falla, solo se loguea y el server arranca igual: un aviso de fotos no
 * puede tumbar el bot, spec-20) y luego cada `PROSPECT_PHOTOS_SWEEP_EVERY_SECONDS` segundos.
 */
export async function startProspectPhotosSweep(): Promise<void> {
  await sweepSafely();
  cron.schedule(PROSPECT_PHOTOS_SWEEP_CRON_EXPRESSION, sweepSafely);
}
