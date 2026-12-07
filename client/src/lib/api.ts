// Llamadas del panel al servidor: a qué servidor se habla (`API_BASE_URL`), cómo se arma la URL de una ruta y el
// `fetch` con la sesión. Movido de `client/src/types.ts` cuando se partió por dominio (spec-12): mismo comportamiento.
import type { ApiFetchInput, ApiPathInput } from '../types/api.types';

/** URL que ya es completa (`http://…` o `https://…`): se usa tal cual. */
const ABSOLUTE_HTTP_URL = /^https?:\/\//i;

/** URL local del navegador (`blob:` o `data:`): se usa tal cual. */
const BROWSER_LOCAL_URL = /^(blob:|data:)/i;

/** URL de un archivo local (`file://…`), de mensajes viejos: se traduce a `/uploads/<archivo>`. */
const FILE_URL = /^file:\/\//i;

/** Terminación `.html` que traían esos archivos viejos. */
const HTML_SUFFIX = /\.html$/i;

/** Servidor del panel en desarrollo con Vite (puerto 5173): el servidor corre aparte en el 3000. */
const VITE_DEV_ORIGIN = 'localhost:5173';

/** Servidor local por omisión (desarrollo, o fuera del navegador). */
const LOCAL_SERVER_URL = 'http://localhost:3000';

/** Servidor configurado en `VITE_API_BASE_URL`, o `null` si no viene. */
function configuredApiBaseUrl(): string | null {
  const raw = import.meta.env.VITE_API_BASE_URL;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

/** Sin configuración: en desarrollo con Vite, el servidor local; en producción, el mismo origen que el panel. */
function defaultApiBaseUrl(): string {
  if (typeof window === 'undefined' || window.location.origin.includes(VITE_DEV_ORIGIN)) return LOCAL_SERVER_URL;
  return window.location.origin;
}

/** Servidor al que habla el panel. */
export const API_BASE_URL = configuredApiBaseUrl() ?? defaultApiBaseUrl();

/** Ruta `/uploads/<archivo>` de una URL `file://` vieja, o `null` si no trae nombre de archivo o no se puede leer. */
function uploadsPathOfFileUrl(input: ApiPathInput): string | null {
  try {
    const filename = new URL(input.path).pathname.split('/').filter(Boolean).pop() ?? '';
    const clean = filename.replace(HTML_SUFFIX, '');
    return clean ? `/uploads/${encodeURIComponent(clean)}` : null;
  } catch {
    // URL ilegible: se trata como una ruta más (abajo).
    return null;
  }
}

/**
 * URL completa para una ruta del servidor. Las URL completas o locales del navegador se dejan igual; las `file://`
 * viejas pasan a `/uploads/<archivo>`; lo demás se pega al servidor (con `/` al inicio).
 */
export function buildApiUrl(input: ApiPathInput): string {
  const path = input.path.trim();
  if (ABSOLUTE_HTTP_URL.test(path) || BROWSER_LOCAL_URL.test(path)) return path;
  const uploadsPath = FILE_URL.test(path) ? uploadsPathOfFileUrl({ path }) : null;
  if (uploadsPath) return `${API_BASE_URL}${uploadsPath}`;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** `fetch` al servidor con la sesión (`Authorization: Bearer`) y JSON como respuesta preferida si no se pide otra. */
export async function apiFetch(input: ApiFetchInput): Promise<Response> {
  const { path, token, headers, ...rest } = input;
  const nextHeaders = new Headers(headers);
  if (token) nextHeaders.set('Authorization', `Bearer ${token}`);
  if (!nextHeaders.has('Accept')) nextHeaders.set('Accept', 'application/json');
  return fetch(buildApiUrl({ path }), { ...rest, headers: nextHeaders });
}
