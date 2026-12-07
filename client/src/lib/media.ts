// Helpers puros de la media de clientes en el panel (spec-00-F1 T2): qué media es privada
// (se pide con token a /api/media) y con qué nombre se descarga (sin PII, §18). Corregido completo en spec-12
// (entradas `*Input`, regex con nombre y el sello de fecha compartido de chatDates).
import type {
  CaptionFilenameInput,
  FilenameInput,
  MediaDownloadInput,
  MediaUrlInput,
  OptionalIsoDateInput
} from '../types/media.types';
import { toLocalDayStamp } from './chatDates';
import { MAX_MEDIA_FILENAME_LENGTH } from './limits';

/** Media en la raíz de uploads (`/uploads/<archivo>`, sin subcarpeta); el nombre se valida aparte. */
const ROOT_UPLOADS_MEDIA = /^\/?uploads\/([^/?#]+)$/;

/**
 * Regla de nombre de archivo de media privada. DEBE coincidir con `SAFE_MEDIA_FILENAME` de
 * `server/src/utils/mediaPath.ts`: si cambia allá, se cambia aquí (el largo máximo está en lib/limits).
 */
const SAFE_MEDIA_FILENAME = /^[A-Za-z0-9._-]+$/;

/** Caracteres que no van en un nombre de archivo de descarga (separadores y reservados de Windows). */
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|]+/g;

/** Dónde empieza la query o el hash de una URL (`?` o `#`). */
const QUERY_OR_HASH = /[?#]/;

/** Extensión al final de un nombre: punto y de 1 a 8 letras o dígitos. */
const FILE_EXTENSION = /\.[A-Za-z0-9]{1,8}$/;

/** Nombre de respaldo si no se puede sacar ninguno del mediaUrl. */
const FALLBACK_DOWNLOAD_NAME = 'archivo';

/**
 * Misma regla que `isSafeMediaFilename` del server (`server/src/utils/mediaPath.ts`): nombre plano,
 * no vacío, de máximo 200 caracteres, sin `..` y sin empezar con `.`.
 */
function isSafeMediaFilename(input: FilenameInput): boolean {
  const { filename } = input;
  if (filename.length === 0 || filename.length > MAX_MEDIA_FILENAME_LENGTH) return false;
  if (!SAFE_MEDIA_FILENAME.test(filename)) return false;
  return !filename.startsWith('.') && !filename.includes('..');
}

/**
 * Clasifica un `mediaUrl`: si es media privada de cliente (raíz de uploads con nombre válido para el
 * server) devuelve la ruta autenticada `/api/media/<archivo>`; si no (subcarpetas de marketing, http(s),
 * blob:, data:, nombres inválidos) devuelve `null` y se sigue con `buildApiUrl`.
 */
export function toPrivateMediaPath(input: MediaUrlInput): string | null {
  const match = ROOT_UPLOADS_MEDIA.exec(input.mediaUrl.trim());
  if (!match || !isSafeMediaFilename({ filename: match[1] })) return null;
  return `/api/media/${encodeURIComponent(match[1])}`;
}

/** Último segmento del path del `mediaUrl` (sin query ni hash), decodificado si se puede. */
function lastPathSegment(input: MediaUrlInput): string {
  const path = input.mediaUrl.trim().split(QUERY_OR_HASH)[0];
  const segment = path.split('/').pop() ?? '';
  try {
    return decodeURIComponent(segment);
  } catch {
    // Escape inválido (`%` suelto): se usa el segmento tal cual.
    return segment;
  }
}

/** Extensión (con punto, en minúsculas) de un nombre, o '' si no tiene. */
function extensionOf(input: FilenameInput): string {
  const match = FILE_EXTENSION.exec(input.filename);
  return match ? match[0].toLowerCase() : '';
}

/** El nombre sin separadores ni caracteres reservados (cada grupo pasa a un espacio), sin espacios a las orillas. */
function sanitizeFilename(input: FilenameInput): string {
  return input.filename.replace(UNSAFE_FILENAME_CHARS, ' ').trim();
}

/** `YYYY-MM-DD` (hora local) de la fecha ISO; si falta o no es fecha válida, la de hoy. */
function toDateStamp(input: OptionalIsoDateInput): string {
  const parsed = input.date ? new Date(input.date) : new Date();
  return toLocalDayStamp({ date: Number.isNaN(parsed.getTime()) ? new Date() : parsed });
}

/** Caption del documento como nombre, con la extensión del archivo si le falta. */
function captionFilename(input: CaptionFilenameInput): string {
  const { caption, extension } = input;
  const needsExtension = extension !== '' && !caption.toLowerCase().endsWith(extension);
  return needsExtension ? `${caption}${extension}` : caption;
}

/**
 * Nombre para el atributo `download` (en vez del UUID del blob). Documento con caption → el caption
 * (+ extensión). Media privada → genérico `<kind>-<YYYY-MM-DD>.<ext>`, nunca el original
 * `<waId>-<ts>-<mediaId>` (PII, §18). Media pública (marketing) → su nombre original.
 */
export function toDownloadFilename(input: MediaDownloadInput): string {
  const { mediaUrl, kind, date, caption } = input;
  const original = sanitizeFilename({ filename: lastPathSegment({ mediaUrl }) });
  const extension = extensionOf({ filename: original });
  const cleanCaption = sanitizeFilename({ filename: caption ?? '' });

  if (cleanCaption) return captionFilename({ caption: cleanCaption, extension });
  if (toPrivateMediaPath({ mediaUrl })) return `${kind}-${toDateStamp({ date })}${extension}`;
  return original || FALLBACK_DOWNLOAD_NAME;
}
