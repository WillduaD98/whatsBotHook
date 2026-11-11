// Helpers puros de la media de clientes en el panel (spec-00-F1 T2): qué media es privada
// (se pide con token a /api/media) y con qué nombre se descarga (sin PII, §18).
import type { MediaDownloadInput } from '../types/media.types';

/** Media en la raíz de uploads (`/uploads/<archivo>`, sin subcarpeta); el nombre se valida aparte. */
const ROOT_UPLOADS_MEDIA = /^\/?uploads\/([^/?#]+)$/;

/**
 * Regla de nombre de archivo de media privada. DEBE coincidir con `server/src/utils/mediaPath.ts`
 * (`SAFE_MEDIA_FILENAME` y `MAX_MEDIA_FILENAME_LENGTH`): si cambia allá, se cambia aquí.
 */
const SAFE_MEDIA_FILENAME = /^[A-Za-z0-9._-]+$/;
const MAX_MEDIA_FILENAME_LENGTH = 200;

/** Caracteres que no van en un nombre de archivo de descarga (separadores y reservados de Windows). */
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|]+/g;

/** Nombre de respaldo si no se puede sacar ninguno del mediaUrl. */
const FALLBACK_DOWNLOAD_NAME = 'archivo';

/**
 * Misma regla que `isSafeMediaFilename` del server (`server/src/utils/mediaPath.ts`): nombre plano,
 * no vacío, de máximo 200 caracteres, sin `..` y sin empezar con `.`.
 */
function isSafeMediaFilename(filename: string): boolean {
  if (filename.length === 0 || filename.length > MAX_MEDIA_FILENAME_LENGTH) return false;
  if (!SAFE_MEDIA_FILENAME.test(filename)) return false;
  return !filename.startsWith('.') && !filename.includes('..');
}

/**
 * Clasifica un `mediaUrl`: si es media privada de cliente (raíz de uploads con nombre válido para el
 * server) devuelve la ruta autenticada `/api/media/<archivo>`; si no (subcarpetas de marketing, http(s),
 * blob:, data:, nombres inválidos) devuelve `null` y se sigue con `buildApiUrl`.
 */
export function toPrivateMediaPath(mediaUrl: string): string | null {
  const match = ROOT_UPLOADS_MEDIA.exec(mediaUrl.trim());
  if (!match || !isSafeMediaFilename(match[1])) return null;
  return `/api/media/${encodeURIComponent(match[1])}`;
}

/** Último segmento del path del `mediaUrl` (sin query ni hash), decodificado si se puede. */
function lastPathSegment(mediaUrl: string): string {
  const path = mediaUrl.trim().split(/[?#]/)[0];
  const segment = path.split('/').pop() ?? '';
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Extensión (con punto, en minúsculas) de un nombre, o '' si no tiene. */
function extensionOf(filename: string): string {
  const match = /\.[A-Za-z0-9]{1,8}$/.exec(filename);
  return match ? match[0].toLowerCase() : '';
}

function sanitizeFilename(name: string): string {
  return name.replace(UNSAFE_FILENAME_CHARS, ' ').trim();
}

/** `YYYY-MM-DD` (hora local) de `isoDate`; si falta o no es fecha válida, la de hoy. */
function toDateStamp(isoDate: string | undefined): string {
  const parsed = isoDate ? new Date(isoDate) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Caption del documento como nombre, con la extensión del archivo si le falta. */
function captionFilename(caption: string, extension: string): string {
  const needsExtension = extension !== '' && !caption.toLowerCase().endsWith(extension);
  return needsExtension ? `${caption}${extension}` : caption;
}

/**
 * Nombre para el atributo `download` (en vez del UUID del blob). Documento con caption → el caption
 * (+ extensión). Media privada → genérico `<kind>-<YYYY-MM-DD>.<ext>`, nunca el original
 * `<waId>-<ts>-<mediaId>` (PII, §18). Media pública (marketing) → su nombre original.
 */
export function toDownloadFilename({ mediaUrl, kind, date, caption }: MediaDownloadInput): string {
  const original = sanitizeFilename(lastPathSegment(mediaUrl));
  const extension = extensionOf(original);
  const cleanCaption = sanitizeFilename(caption ?? '');

  if (cleanCaption) return captionFilename(cleanCaption, extension);
  if (toPrivateMediaPath(mediaUrl)) return `${kind}-${toDateStamp(date)}${extension}`;
  return original || FALLBACK_DOWNLOAD_NAME;
}
