// Baja la foto o el documento de un mensaje entrante (spec-02 Fase 2, inventario P4–P5): pide la URL a Meta,
// descarga con media.service y devuelve la llave `/uploads/<archivo>`. Si algo falla, el mensaje sigue sin media.
import { buildMediaFilename } from "../mappers/incomingMessage.mapper.js";
import type { DownloadIncomingMediaInput } from "../types/incomingMessage.types.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { downloadMedia, getMediaUrl } from "./media.service.js";

const log = createLogger("incoming-media");

/**
 * Descarga el adjunto y devuelve su `mediaUrl` (`/uploads/<waId>-<timestamp>-<mediaId>.<ext>`), o `undefined`
 * si no hay adjunto, Meta no da URL o la descarga falla (nunca lanza: el mensaje se procesa sin media).
 * Los logs solo llevan el tipo de adjunto y el id de Meta (sin URL ni teléfono, §22).
 */
export async function downloadIncomingMedia(input: DownloadIncomingMediaInput): Promise<string | undefined> {
  const { waId, download } = input;
  if (!download) return undefined;
  const { kind, mediaId, extension } = download;
  try {
    const url = await getMediaUrl({ mediaId });
    if (!url) {
      log.warn("No se pudo obtener URL del media entrante", { kind, mediaId });
      return undefined;
    }
    const filename = buildMediaFilename({ waId: normalizeTo({ waId }), mediaId, extension, timestamp: Date.now() });
    const localPath = await downloadMedia({ mediaUrl: url, filename });
    return localPath || undefined;
  } catch (error) {
    log.error("Error procesando media entrante", { kind, mediaId, error: toSafeErrorFields(error) });
    return undefined;
  }
}
