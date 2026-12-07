// Endpoint del panel para bajar media de clientes (comprobantes, INE, fotos/documentos del chat) con sesión.
// Delgado (CLAUDE.md §7): valida el nombre → checa que esté registrado (D3.1) → responde el archivo.
// Inválido, no registrado o ausente en disco salen igual como 404 (no se revela por qué).
import fs from "fs";
import type { NextFunction, Request, Response } from "express";
import { privateMediaPath, uploadsPath } from "../config/paths.js";
import { MediaError } from "../errors/MediaErrores.js";
import { toMediaContentHeaders } from "../mappers/mediaContent.mapper.js";
import { findRegisteredMedia } from "../services/mediaAccess.service.js";
import type { MediaFileLocateInput } from "../types/media.types.js";
import { isFileNotFoundError } from "../utils/fsErrors.js";
import { buildUploadsMediaUrl, resolveMediaFilePath } from "../utils/mediaPath.js";

/**
 * Ruta física de `filename`: primero el directorio privado (media nueva, T4); si no está ahí,
 * la raíz legada de `uploadsPath` (hasta la migración T5). `null` si el nombre no es seguro.
 * Si no existe en ninguno, devuelve la legada y `sendFile` responde ENOENT → 404.
 */
function locateMediaFile(input: MediaFileLocateInput): string | null {
  const privatePath = resolveMediaFilePath(privateMediaPath, input.filename);
  const legacyPath = resolveMediaFilePath(uploadsPath, input.filename);
  if (!privatePath || !legacyPath) return null;
  return fs.existsSync(privatePath) ? privatePath : legacyPath;
}

/** GET /api/media/:filename → binario del archivo, con el Content-Type de su mimeType guardado. */
export const getMedia = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = String(req.params.filename ?? "");
    const filePath = locateMediaFile({ filename });
    if (!filePath) throw new MediaError({ mediaCode: "MEDIA_NOT_FOUND" });

    const registered = await findRegisteredMedia(buildUploadsMediaUrl(filename));
    if (!registered) throw new MediaError({ mediaCode: "MEDIA_NOT_FOUND" });

    const { contentType, contentDisposition } = toMediaContentHeaders(registered.mimeType);
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", contentDisposition);
    res.setHeader("Cache-Control", "private, no-store");

    return res.sendFile(filePath, { dotfiles: "deny" }, (err) => {
      if (!err || res.headersSent) return;
      // Los headers del archivo no aplican a la respuesta de error (JSON): se quitan para que
      // errorHandler responda con application/json y no con el tipo de la imagen.
      res.removeHeader("Content-Type");
      res.removeHeader("Content-Disposition");
      // El archivo estaba registrado en BD pero ya no existe en disco: es un 404, no una falla nuestra.
      next(isFileNotFoundError({ value: err }) ? new MediaError({ mediaCode: "MEDIA_NOT_FOUND" }) : err);
    });
  } catch (err) {
    return next(err);
  }
};
