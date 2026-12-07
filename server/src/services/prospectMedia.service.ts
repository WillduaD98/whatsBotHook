// Lee del disco un archivo que mandó el prospecto (foto del negocio o comprobante, spec-12), ya descargado por
// `downloadIncomingMedia` en la carpeta privada, para revisar su tipo real y sacar su huella. Sin rutas en los logs.
import { promises as fs } from "fs";
import path from "path";
import { privateMediaPath } from "../config/paths.js";
import type { ProspectMediaInput } from "../types/prospectApplication.types.js";
import { isFileNotFoundError } from "../utils/fsErrors.js";
import { createLogger } from "../utils/logger.js";
import { resolveMediaFilePath } from "../utils/mediaPath.js";

const log = createLogger("prospect-media");

/**
 * El contenido del archivo `/uploads/<archivo>`, o `null` si el nombre no es seguro o el archivo no existe (el paso lo
 * trata como si no hubiera llegado). Cualquier otra falla del disco es nuestra y se relanza (§9).
 */
export async function readProspectMedia(input: ProspectMediaInput): Promise<Buffer | null> {
  const filePath = resolveMediaFilePath(privateMediaPath, path.basename(input.mediaUrl));
  if (!filePath) {
    log.warn("Archivo del prospecto con nombre no seguro; se ignora");
    return null;
  }
  try {
    return await fs.readFile(filePath);
  } catch (error: unknown) {
    if (!isFileNotFoundError({ value: error })) throw error;
    log.warn("El archivo del prospecto ya no existe; se ignora");
    return null;
  }
}
