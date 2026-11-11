import path from "path";
import { fileURLToPath } from "url";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(configDir, "..");

export const serverRoot = path.resolve(srcRoot, "..");
export const repoRoot = path.resolve(serverRoot, "..");
export const uploadsPath = path.join(serverRoot, "public/uploads");

/**
 * Directorio físico de la media que mandan los clientes por WhatsApp (INE, comprobantes, fotos del chat).
 * Vive FUERA de `public/` para que ningún `express.static` pueda alcanzarla; solo sale por
 * `GET /api/media/:filename` con `requireAuth` (spec-00-F1 T4, CLAUDE.md §18/§23).
 */
export const privateMediaPath = path.join(serverRoot, "storage/private-media");

export function resolveUploadsPath(...segments: string[]) {
  return path.join(uploadsPath, ...segments);
}

export function resolvePublicPath(...segments: string[]) {
  return path.join(serverRoot, "public", ...segments);
}
