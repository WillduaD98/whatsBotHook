// Carpetas de archivos del server. Con MEDIA_ROOT (el disco persistente de Render, spec-61) la media vive ahí:
// `MEDIA_ROOT/private-media` (clientes) y `MEDIA_ROOT/uploads` (marketing). Sin MEDIA_ROOT (desarrollo y tests) todo
// sigue dentro de `server/`, como antes. Es el único lector de MEDIA_ROOT; el valor ya llega validado de config/env.
import path from "path";
import { env } from "./env.js";
import { serverRoot } from "./roots.js";
import type { UploadsSubdirInput } from "../types/path.types.js";

/** El disco de media (MEDIA_ROOT), o `null` sin él: entonces todo queda dentro de `server/`. */
const mediaRoot = env.mediaRoot;

/**
 * La carpeta `uploads/` que viene con el repo: con MEDIA_ROOT solo se lee, como respaldo de las imágenes de marketing
 * versionadas (spec-61); sin MEDIA_ROOT es la misma `uploadsPath`.
 */
export const repoUploadsPath = path.join(serverRoot, "public/uploads");

/** La raíz de `uploads/` donde se escribe: las subcarpetas de marketing (y, como legado, la media vieja de clientes). */
export const uploadsPath = mediaRoot ? path.join(mediaRoot, "uploads") : repoUploadsPath;

/**
 * Directorio físico de la media que mandan los clientes por WhatsApp (INE, comprobantes, fotos del chat).
 * Vive FUERA de `public/` y de `uploads/` para que ningún `express.static` pueda alcanzarla; solo sale por
 * `GET /api/media/:filename` con `requireAuth` (spec-00-F1 T4, CLAUDE.md §18/§23).
 */
export const privateMediaPath = mediaRoot ? path.join(mediaRoot, "private-media") : path.join(serverRoot, "storage/private-media");

/** La carpeta de una subcarpeta de `uploads/`, en la raíz donde se escribe. */
export function resolveUploadsPath(input: UploadsSubdirInput): string {
  return path.join(uploadsPath, input.subdir);
}
