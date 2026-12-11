// Baja la foto o el documento de un mensaje entrante (spec-02 Fase 2, inventario P4–P5): pide la URL a Meta,
// descarga con media.service y devuelve la llave `/uploads/<archivo>` con su peso. Antes revisa el tope diario de
// archivos del número (spec-48): si no cabe, no se guarda nada y el cliente recibe el aviso (una vez al día). Si algo
// de Meta o del disco falla, el mensaje sigue sin media.
import { buildMediaFilename } from "../mappers/incomingMessage.mapper.js";
import type { DownloadIncomingMediaInput, IncomingMediaFetchInput, IncomingMediaResult } from "../types/incomingMessage.types.js";
import type { MediaDownloadOutcome } from "../types/media.types.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { notifyMediaQuotaReached, remainingInboundMediaBytes } from "./inboundMediaQuota.service.js";
import { downloadMedia, getMediaUrl } from "./media.service.js";

const log = createLogger("incoming-media");

/** Sin archivo: no había, Meta no dio URL o la descarga falló. */
const NO_MEDIA: IncomingMediaResult = { mediaUrl: undefined, mediaBytes: undefined, mediaRejected: undefined };

/** No se guardó por el tope diario del número (spec-48). */
const DAILY_QUOTA_REJECTED: IncomingMediaResult = { mediaUrl: undefined, mediaBytes: undefined, mediaRejected: "DAILY_QUOTA" };

/** Descarga que no se hizo (Meta no dio URL, o falló algo de Meta o del disco). */
const FETCH_FAILED: MediaDownloadOutcome = { status: "FAILED" };

/** El archivo no cabe en lo que le queda al número (por lo que anuncia Meta o por el corte de la descarga). */
const OVER_QUOTA: MediaDownloadOutcome = { status: "OVER_QUOTA" };

/**
 * Pide la URL y baja el archivo con el corte en los bytes que caben. Si Meta anuncia un peso mayor, ni se descarga.
 * Nunca lanza: un fallo de Meta o del disco → `FAILED`. Los logs solo llevan el tipo de adjunto y el id de Meta (sin
 * URL ni teléfono, §22).
 */
async function fetchIncomingMedia(input: IncomingMediaFetchInput): Promise<MediaDownloadOutcome> {
  const { waId, download, maxBytes } = input;
  const { kind, mediaId, extension } = download;
  try {
    const info = await getMediaUrl({ mediaId });
    if (!info) {
      log.warn("No se pudo obtener URL del media entrante", { kind, mediaId });
      return FETCH_FAILED;
    }
    if (info.fileSize !== null && info.fileSize > maxBytes) return OVER_QUOTA;
    const filename = buildMediaFilename({ waId: normalizeTo({ waId }), mediaId, extension, timestamp: Date.now() });
    return await downloadMedia({ mediaUrl: info.url, filename, maxBytes });
  } catch (error) {
    log.error("Error procesando media entrante", { kind, mediaId, error: toSafeErrorFields(error) });
    return FETCH_FAILED;
  }
}

/**
 * Descarga el adjunto si cabe en el tope diario del número y devuelve cómo quedó: guardado (`mediaUrl`
 * `/uploads/<waId>-<timestamp>-<mediaId>.<ext>` y su peso), no guardado por el tope (`DAILY_QUOTA`, con el aviso al
 * cliente) o sin archivo. La suma de lo guardado va fuera del try: un fallo de la BD sube (§9).
 */
export async function downloadIncomingMedia(input: DownloadIncomingMediaInput): Promise<IncomingMediaResult> {
  const { waId, senderPhoneNumberId, download } = input;
  if (!download) return NO_MEDIA;
  const maxBytes = await remainingInboundMediaBytes({ waId, now: new Date() });
  const outcome = maxBytes > 0 ? await fetchIncomingMedia({ waId, download, maxBytes }) : OVER_QUOTA;
  if (outcome.status === "OVER_QUOTA") {
    log.warn("Archivo entrante no guardado: tope diario del número", { kind: download.kind, mediaId: download.mediaId });
    await notifyMediaQuotaReached({ waId, senderPhoneNumberId });
    return DAILY_QUOTA_REJECTED;
  }
  if (outcome.status === "FAILED") return NO_MEDIA;
  return { mediaUrl: outcome.mediaUrl, mediaBytes: outcome.bytes, mediaRejected: undefined };
}
