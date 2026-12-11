// Tope diario de archivos por número de WhatsApp (spec-48, WD: 300 MB cada 24 h, sin tope por archivo). Se guarda en
// Mongo, así que sobrevive los deploys: el peso va en cada mensaje (`Message.mediaBytes`) y la fecha del último aviso
// en la conversación (`mediaQuotaNoticeAt`). El 52 y el 521 cuentan juntos (`waIdVariants`). Sin teléfono en logs
// (§22).
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { INBOUND_MEDIA_WINDOW_MS, MAX_INBOUND_MEDIA_BYTES_PER_DAY } from "../shared/limits.constants.js";
import { MEDIA_DAILY_QUOTA_TEXT } from "../shared/mediaQuotaMessages.constants.js";
import type { InboundMediaBytesRow, InboundMediaQuotaInput, InboundNoticeTarget } from "../types/incomingMessage.types.js";
import { normalizeTo, waIdVariants } from "../utils/normalize.js";
import { sendBotNoticeSafely } from "./botNotice.service.js";

/** Inicio de la ventana móvil: hace 24 h. */
function windowStartOf(input: InboundMediaQuotaInput): Date {
  return new Date(input.now.getTime() - INBOUND_MEDIA_WINDOW_MS);
}

/**
 * Bytes que todavía se le pueden guardar a ese número: el tope menos lo guardado en las últimas 24 h (0 si ya llegó).
 * Un fallo de la BD sube (§9): no se descarga a ciegas.
 *
 * Concurrencia: el worker procesa los mensajes de un mismo waId uno por uno (`activeWaIds` en
 * webhookWorker.service.ts), así que dos archivos del mismo número no leen esta suma a la vez. Tolerancia aceptada
 * (spec-48, decisión 9): si llegaran a la vez con 52 y con 521, o con más de una instancia del servidor, se podría
 * pasar del tope por un archivo por cada mensaje simultáneo.
 */
export async function remainingInboundMediaBytes(input: InboundMediaQuotaInput): Promise<number> {
  const rows = await Message.aggregate<InboundMediaBytesRow>([
    {
      $match: {
        waId: { $in: waIdVariants({ waId: input.waId }) },
        direction: "incoming",
        createdAt: { $gt: windowStartOf(input) },
        mediaBytes: { $gt: 0 }
      }
    },
    { $group: { _id: null, total: { $sum: { $ifNull: ["$mediaBytes", 0] } } } }
  ]);
  return Math.max(0, MAX_INBOUND_MEDIA_BYTES_PER_DAY - (rows[0]?.total ?? 0));
}

/**
 * Reclama el aviso del día en un solo paso atómico: `true` si no se le ha avisado en las últimas 24 h (y ya quedó la
 * fecha de hoy); `false` si ya se le avisó.
 */
async function claimMediaQuotaNotice(input: InboundMediaQuotaInput): Promise<boolean> {
  const result = await Conversation.updateOne(
    {
      waId: normalizeTo(input),
      $or: [{ mediaQuotaNoticeAt: null }, { mediaQuotaNoticeAt: { $lte: windowStartOf(input) } }]
    },
    { $set: { mediaQuotaNoticeAt: input.now } }
  );
  return result.modifiedCount > 0;
}

/**
 * Le avisa al cliente que llegó al tope, como máximo una vez cada 24 h, desde el número del negocio al que escribió
 * (spec-49), y lo deja en su chat. Un fallo al mandar
 * (Meta) se atrapa y queda en el log, porque el mensaje entrante se sigue procesando (§9); un fallo de la BD sube.
 * El aviso del día se reclama antes de mandar (así dos mensajes no avisan dos veces): si Meta falla, ese número se
 * queda sin aviso hasta que pasen 24 h. Aceptado por §9; el panel igual muestra la nota en cada archivo no guardado.
 */
export async function notifyMediaQuotaReached(input: InboundNoticeTarget): Promise<void> {
  if (!(await claimMediaQuotaNotice({ waId: input.waId, now: new Date() }))) return;
  await sendBotNoticeSafely({
    waId: input.waId,
    senderPhoneNumberId: input.senderPhoneNumberId,
    text: MEDIA_DAILY_QUOTA_TEXT,
    failureLog: "No salió el aviso del tope diario de archivos"
  });
}
