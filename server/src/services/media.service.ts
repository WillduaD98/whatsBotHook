// Descarga de media entrante de WhatsApp (Graph API de Meta) y guardado en el directorio privado del server; y el
// borrado de los archivos de una persona que se borra por inactividad (spec-34).
import axios from "axios";
import fs from "fs";
import path from "path";
import type { Readable } from "stream";
import { pipeline } from "stream/promises";
import { env } from "../config/env.js";
import { privateMediaPath, uploadsPath } from "../config/paths.js";
import { MediaError } from "../errors/MediaErrores.js";
import { metaMediaUrlResponseSchema } from "../schemas/metaMediaUrl.schema.js";
import { MAX_MEDIA_REDIRECTS } from "../shared/limits.constants.js";
import type {
  DownloadFailureLogInput,
  MediaDownloadInput,
  MediaFilesDeleteInput,
  MediaUrlRequestInput,
  RedirectGuard,
  RedirectGuardInput,
  StreamToFileInput
} from "../types/media.types.js";
import { createLogger } from "../utils/logger.js";
import { isAllowedMediaUrl, META_MEDIA_ORIGINS, readUrlHost } from "../utils/mediaHost.js";
import { buildUploadsMediaUrl, resolveMediaFilePath } from "../utils/mediaPath.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("media");

/**
 * Pide a Graph la URL temporal de descarga de un media de WhatsApp. `null` si Meta falla o si la
 * respuesta no trae `url` como string (se valida con Zod, §17). El error se loguea solo con campos seguros (sin token
 * ni headers).
 */
export async function getMediaUrl(input: MediaUrlRequestInput): Promise<string | null> {
  try {
    const url = `https://graph.facebook.com/${env.GRAPH_VERSION}/${input.mediaId}`;
    const response = await axios.get<unknown>(url, {
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }
    });
    const parsed = metaMediaUrlResponseSchema.safeParse(response.data);
    return parsed.success ? parsed.data.url : null;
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
 * Cualquier fallo (rechazo, red, escritura) → `null`, sin archivo a medias y con log de campos seguros.
 */
export async function downloadMedia(input: MediaDownloadInput): Promise<string | null> {
  const { mediaUrl, filename } = input;
  const allowedOrigins = input.allowedOrigins ?? META_MEDIA_ORIGINS;
  if (!isAllowedMediaUrl(mediaUrl, allowedOrigins)) {
    log.warn("Descarga de media rechazada: origen fuera de la allowlist", { host: readUrlHost(mediaUrl) });
    return null;
  }

  const redirectGuard = createRedirectGuard({ allowedOrigins });
  try {
    const response = await axios.request<Readable>({
      method: "GET",
      url: mediaUrl,
      responseType: "stream",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` },
      maxRedirects: MAX_MEDIA_REDIRECTS,
      beforeRedirect: redirectGuard.beforeRedirect
    });
    await writeStreamToFile({ source: response.data, filePath: path.join(privateMediaPath, filename) });
    return buildUploadsMediaUrl(filename);
  } catch (error) {
    logDownloadFailure({ error, rejectedRedirectHost: redirectGuard.rejectedHost() });
    return null;
  }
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
 * Escribe el stream completo en `filePath` (crea el directorio si falta) y espera a que termine (R23).
 * Si la escritura falla, borra el archivo parcial y relanza el error original para que el llamador lo loguee.
 */
async function writeStreamToFile(input: StreamToFileInput): Promise<void> {
  const { source, filePath } = input;
  try {
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(source, fs.createWriteStream(filePath));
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
