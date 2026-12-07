// Imagen fija del encabezado de la plantilla prox_credito_gancho: la sube el operador desde el panel y se reutiliza en
// cada envío. Vive en uploads/piloto/ para que el panel también la pueda mostrar. Solo hay una vigente (JPG o PNG).
import fs from "fs/promises";
import path from "path";
import { resolveUploadsPath } from "../config/paths.js";
import { isHookImageMimeType } from "../mappers/pilotoRequest.mapper.js";
import { HOOK_IMAGE_FORMATS } from "../shared/pilotoTemplates.constants.js";
import type { HookImage, HookImageFormatInput, HookImagePathInput, HookImageSaveInput } from "../types/piloto.types.js";
import { isFileNotFoundError } from "../utils/fsErrors.js";

/** Formatos de la imagen en el orden en que se busca la vigente (el de `HOOK_IMAGE_FORMATS`: JPG, después PNG). */
const HOOK_IMAGE_MIME_TYPES = Object.keys(HOOK_IMAGE_FORMATS).filter(isHookImageMimeType);

/** Carpeta de la imagen del gancho dentro de uploads/. */
const HOOK_IMAGE_DIR = resolveUploadsPath("piloto");

/** Nombre del archivo sin extensión (la extensión sale del formato). */
const HOOK_IMAGE_BASENAME = "prox_credito_gancho";

/** Nombre del archivo de la imagen según su formato (`prox_credito_gancho.jpg` o `.png`). */
function hookImageFilename(input: HookImageFormatInput): string {
  return `${HOOK_IMAGE_BASENAME}.${HOOK_IMAGE_FORMATS[input.mimeType]}`;
}

/**
 * Fecha de modificación del archivo, o `null` si no está ("no hay imagen" es el caso normal). Cualquier otra falla del
 * disco es nuestra y sube (§9).
 */
async function modifiedAt(input: HookImagePathInput): Promise<Date | null> {
  try {
    return (await fs.stat(input.filePath)).mtime;
  } catch (err) {
    if (isFileNotFoundError({ value: err })) return null;
    throw err;
  }
}

/** La imagen vigente (JPG o PNG); `null` si todavía no se ha subido ninguna. */
export async function findHookImage(): Promise<HookImage | null> {
  for (const mimeType of HOOK_IMAGE_MIME_TYPES) {
    const filename = hookImageFilename({ mimeType });
    const filePath = path.join(HOOK_IMAGE_DIR, filename);
    const mtime = await modifiedAt({ filePath });
    if (mtime) return { path: filePath, filename, mimeType, url: `/uploads/piloto/${filename}?v=${mtime.getTime()}` };
  }
  return null;
}

/** Reemplaza la imagen: escribe la nueva y borra la del otro formato, para que solo quede una vigente. */
export async function saveHookImage(input: HookImageSaveInput): Promise<HookImage> {
  const { buffer, mimeType } = input;
  await fs.mkdir(HOOK_IMAGE_DIR, { recursive: true });
  await fs.writeFile(path.join(HOOK_IMAGE_DIR, hookImageFilename({ mimeType })), buffer);
  const otherMimeTypes = HOOK_IMAGE_MIME_TYPES.filter((other) => other !== mimeType);
  await Promise.all(
    otherMimeTypes.map((other) => fs.rm(path.join(HOOK_IMAGE_DIR, hookImageFilename({ mimeType: other })), { force: true }))
  );

  const saved = await findHookImage();
  // Recién escrita: si no aparece es falla del disco, no del operador (sube como 500).
  if (!saved) throw new Error(`[ganchoImagen] no se encontró la imagen recién guardada en ${HOOK_IMAGE_DIR}`);
  return saved;
}
