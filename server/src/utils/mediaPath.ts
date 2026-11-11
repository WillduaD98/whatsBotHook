// Resolución segura del archivo de media que pide el panel: convierte el `:filename` de la URL en una ruta
// absoluta SOLO si es un nombre plano y queda dentro del directorio permitido (anti path traversal).
import path from "path";

/** Nombre plano permitido: letras, dígitos, punto, guion y guion bajo. Sin `/`, `\`, `%` ni espacios. */
const SAFE_MEDIA_FILENAME = /^[A-Za-z0-9._-]+$/;

/** Tope de longitud del nombre; los que genera `downloadMedia` (`<waId>-<ts>-<mediaId>.<ext>`) miden ~60. */
const MAX_MEDIA_FILENAME_LENGTH = 200;

/** Prefijo con el que se guardan en BD (`Message.mediaUrl` / `PaymentProof.mediaUrl`) los archivos de la raíz de uploads. */
const UPLOADS_URL_PREFIX = "/uploads/";

/**
 * Indica si `filename` es un nombre de archivo plano y seguro de servir.
 * Rechaza vacíos, demasiado largos, con separadores de ruta, con `..` y los que empiezan con `.` (ocultos).
 */
export function isSafeMediaFilename(filename: string): boolean {
  if (filename.length === 0 || filename.length > MAX_MEDIA_FILENAME_LENGTH) return false;
  if (!SAFE_MEDIA_FILENAME.test(filename)) return false;
  return !filename.startsWith(".") && !filename.includes("..");
}

/**
 * Devuelve la ruta absoluta de `filename` dentro de `baseDir`, o `null` si el nombre no es seguro
 * o la ruta resuelta se sale del directorio (defensa en profundidad además del patrón del nombre).
 */
export function resolveMediaFilePath(baseDir: string, filename: string): string | null {
  if (!isSafeMediaFilename(filename)) return null;

  const root = path.resolve(baseDir);
  const resolved = path.resolve(root, filename);
  const relative = path.relative(root, resolved);
  const staysInside = relative.length > 0 && !relative.startsWith("..") && !path.isAbsolute(relative);
  return staysInside ? resolved : null;
}

/** `mediaUrl` con el que la BD registra un archivo de la raíz de uploads; es la llave de la pertenencia (D3.1). */
export function buildUploadsMediaUrl(filename: string): string {
  return `${UPLOADS_URL_PREFIX}${filename}`;
}
