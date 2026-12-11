// Descarga de media entrante de WhatsApp (Graph API de Meta) y guardado en el directorio privado del server, con su
// peso, tiempo máximo y corte por el tope diario del número (spec-48); y el borrado de los archivos de una persona que
// se borra por inactividad (spec-34).
import axios from "axios";
import fs from "fs";
import path from "path";
import { Transform, type Readable } from "stream";
import { pipeline } from "stream/promises";
import { env } from "../config/env.js";
import { privateMediaPath, uploadsPath } from "../config/paths.js";
import { MediaError } from "../errors/MediaErrores.js";
import { metaMediaUrlResponseSchema } from "../schemas/metaMediaUrl.schema.js";
import { MAX_MEDIA_REDIRECTS, MEDIA_DOWNLOAD_TIMEOUT_MS, MEDIA_URL_TIMEOUT_MS } from "../shared/limits.constants.js";
import type {
  ByteLimit,
  ByteLimitInput,
  DownloadFailureLogInput,
  MediaDownloadInput,
  MediaDownloadOutcome,
  MediaFilesDeleteInput,
  MediaUrlRequestInput,
  MetaMediaInfo,
  RedirectGuard,
  RedirectGuardInput,
  StreamToFileInput
} from "../types/media.types.js";
import { createLogger } from "../utils/logger.js";
import { isAllowedMediaUrl, META_MEDIA_ORIGINS, readUrlHost } from "../utils/mediaHost.js";
import { buildUploadsMediaUrl, resolveMediaFilePath } from "../utils/mediaPath.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("media");

/** Descarga que no se pudo hacer (origen fuera de la allowlist, rechazo, red, tiempo, escritura). */
const DOWNLOAD_FAILED: MediaDownloadOutcome = { status: "FAILED" };

/**
 * Pide a Graph la URL temporal de descarga de un media de WhatsApp y el peso que anuncia (spec-48), con tiempo máximo
 * (`MEDIA_URL_TIMEOUT_MS`). `null` si Meta falla o tarda, o si la respuesta no trae `url` como string (Zod, §17). El
 * error se loguea solo con campos seguros (sin token ni headers).
 */
export async function getMediaUrl(input: MediaUrlRequestInput): Promise<MetaMediaInfo | null> {
  try {
    const url = `https://graph.facebook.com/${env.GRAPH_VERSION}/${input.mediaId}`;
    const response = await axios.get<unknown>(url, {
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
      timeout: MEDIA_URL_TIMEOUT_MS
    });
    const parsed = metaMediaUrlResponseSchema.safeParse(response.data);
    return parsed.success ? { url: parsed.data.url, fileSize: parsed.data.file_size } : null;
  } catch (error) {
    log.error("Error al obtener URL del media", { error: toSafeErrorFields(error) });
    return null;
  }
}

/**
 * Baja el archivo de Meta y lo escribe en `privateMediaPath` (fuera de `public/`, spec-00-F1 T4).
 * Devuelve `/uploads/<filename>`: es la **llave lógica** que se guarda en `Message.mediaUrl` /
 * `PaymentProof.mediaUrl` (pertenencia D3.1, y la que el panel clasifica como privada), NO la ruta física.
 * `GET /api/media/:filename` la resuelve contra el directorio privado y, como legado, contra `uploadsPath`.
 *
 * Solo descarga si el origen de `mediaUrl` está en `allowedOrigins` (default: servidor de media de Meta); si no,
 * no hace la petición, así que el token no sale (spec-00 F6b, §24). Lo mismo vale para cada redirect (F6b2):
 * un destino fuera de la allowlist se aborta antes de pedirlo. `allowedOrigins` se pasa solo en tests.
 * Con `maxBytes` (spec-48) la descarga se corta en cuanto se pasa (`OVER_QUOTA`), y toda la descarga tiene un tiempo
 * máximo (`MEDIA_DOWNLOAD_TIMEOUT_MS`). Cualquier otro fallo (rechazo, red, tiempo, escritura) → `FAILED`. En los dos
 * casos no queda archivo a medias; el log lleva solo campos seguros.
 */
export async function downloadMedia(input: MediaDownloadInput): Promise<MediaDownloadOutcome> {
  const { mediaUrl, filename } = input;
  const allowedOrigins = input.allowedOrigins ?? META_MEDIA_ORIGINS;
  if (!isAllowedMediaUrl(mediaUrl, allowedOrigins)) {
    log.warn("Descarga de media rechazada: origen fuera de la allowlist", { host: readUrlHost(mediaUrl) });
    return DOWNLOAD_FAILED;
  }

  const redirectGuard = createRedirectGuard({ allowedOrigins });
  const byteLimit = createByteLimit({ maxBytes: input.maxBytes });
  try {
    const response = await axios.request<Readable>({
      method: "GET",
      url: mediaUrl,
      responseType: "stream",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
      maxRedirects: MAX_MEDIA_REDIRECTS,
      beforeRedirect: redirectGuard.beforeRedirect,
      signal: AbortSignal.timeout(MEDIA_DOWNLOAD_TIMEOUT_MS)
    });
    const filePath = path.join(privateMediaPath, filename);
    await writeStreamToFile({ source: response.data, byteLimit: byteLimit.stream, filePath });
    return { status: "DOWNLOADED", mediaUrl: buildUploadsMediaUrl(filename), bytes: byteLimit.bytes() };
  } catch (error) {
    if (byteLimit.exceeded()) return { status: "OVER_QUOTA" };
    logDownloadFailure({ error, rejectedRedirectHost: redirectGuard.rejectedHost() });
    return DOWNLOAD_FAILED;
  }
}

/**
 * Cuenta los bytes que pasan hacia el disco y, si se pasan de `maxBytes`, corta el flujo con error (spec-48): el
 * archivo a medias lo borra `writeStreamToFile`. Sin `maxBytes` solo cuenta.
 */
function createByteLimit(input: ByteLimitInput): ByteLimit {
  const { maxBytes } = input;
  let bytes = 0;
  let exceeded = false;
  const stream = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;
      if (maxBytes === undefined || bytes <= maxBytes) return callback(null, chunk);
      exceeded = true;
      return callback(new MediaError({ mediaCode: "MEDIA_DAILY_QUOTA" }));
    }
  });
  return { stream, bytes: () => bytes, exceeded: () => exceeded };
}

/**
 * `beforeRedirect` para axios/follow-redirects: corre ANTES de pedir el destino del redirect. Si el destino
 * no se puede leer o su origen no está en `allowedOrigins`, guarda su host y lanza `MediaError` para abortar
 * (falla cerrado). `options` viene tipado laxo: el destino solo se acepta si `href` es string.
 */
function createRedirectGuard(input: RedirectGuardInput): RedirectGuard {
  const { allowedOrigins } = input;
  let rejectedHost: string | null = null;
  const beforeRedirect = (options: Record<string, unknown>): void => {
    const target = typeof options.href === "string" ? options.href : "";
    if (isAllowedMediaUrl(target, allowedOrigins)) return;
    rejectedHost = readUrlHost(target);
    throw new MediaError({ mediaCode: "MEDIA_REDIRECT_REJECTED" });
  };
  return { beforeRedirect, rejectedHost: (): string | null => rejectedHost };
}

/**
 * Un solo log por descarga fallida: `warn` con el host si fue un redirect rechazado
 * (axios envuelve el `MediaError`, por eso se usa el host guardado y no el error); si no, `error` con campos seguros.
 */
function logDownloadFailure(input: DownloadFailureLogInput): void {
  if (input.rejectedRedirectHost !== null) {
    log.warn("Redirect de media rechazado: destino fuera de la allowlist", { host: input.rejectedRedirectHost });
    return;
  }
  log.error("Error al descargar media", { error: toSafeErrorFields(input.error) });
}

/**
 * Escribe el stream completo en `filePath`, pasando por el contador de bytes (crea el directorio si falta), y espera a
 * que termine (R23). Si la escritura falla o el contador corta (spec-48), borra el archivo parcial y relanza el error
 * original para que el llamador lo maneje.
 */
async function writeStreamToFile(input: StreamToFileInput): Promise<void> {
  const { source, byteLimit, filePath } = input;
  try {
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(source, byteLimit, fs.createWriteStream(filePath));
  } catch (error) {
    await fs.promises.rm(filePath, { force: true });
    throw error;
  }
}

/**
 * Borra los archivos de esos `mediaUrl` (spec-34), en el directorio privado y en la raíz legada de uploads. Solo toca
 * nombres seguros dentro de esos directorios (`resolveMediaFilePath`); un archivo que ya no existe no es error.
 */
export async function deleteMediaFiles(input: MediaFilesDeleteInput): Promise<void> {
  const filePaths = input.mediaUrls.flatMap((mediaUrl) => {
    const filename = path.basename(mediaUrl);
    return [privateMediaPath, uploadsPath].flatMap((dir) => resolveMediaFilePath(dir, filename) ?? []);
  });
  await Promise.all(filePaths.map((filePath) => fs.promises.rm(filePath, { force: true })));
}
