// Imágenes JPG/PNG que el panel sube al disco del server (las de los niveles, spec-55): buscar la vigente,
// reemplazarla y borrarla. Viven en una subcarpeta pública de uploads/ (allowlist de app.ts) para que el panel las
// muestre. De cada una hay a lo más un archivo vigente (JPG o PNG). Lo usa loyaltyLevel.service; la carpeta y el
// nombre los arma siempre el servidor.
import fs from "fs/promises";
import path from "path";
import { resolveUploadsPath } from "../config/paths.js";
import { isHookImageMimeType } from "../mappers/pilotoRequest.mapper.js";
import { HOOK_IMAGE_FORMATS } from "../shared/pilotoTemplates.constants.js";
import type {
  DiskImageFilenameInput,
  DiskImageFormatsInput,
  DiskImageLocationInput,
  DiskImagePathInput,
  DiskImageSaveInput
} from "../types/diskImage.types.js";
import type { LevelImage } from "../types/loyaltyLevel.types.js";
import { isFileNotFoundError } from "../utils/fsErrors.js";

/** Formatos en el orden en que se busca la vigente (el de `HOOK_IMAGE_FORMATS`: JPG, después PNG). */
const DISK_IMAGE_MIME_TYPES = Object.keys(HOOK_IMAGE_FORMATS).filter(isHookImageMimeType);

/** Nombre del archivo según su formato (`<basename>.jpg` o `.png`). */
function diskImageFilename(input: DiskImageFilenameInput): string {
  return `${input.basename}.${HOOK_IMAGE_FORMATS[input.mimeType]}`;
}

/**
 * Fecha de modificación del archivo, o `null` si no está ("no hay imagen" es el caso normal). Cualquier otra falla del
 * disco es nuestra y sube (§9).
 */
async function modifiedAt(input: DiskImagePathInput): Promise<Date | null> {
  try {
    return (await fs.stat(input.filePath)).mtime;
  } catch (err) {
    if (isFileNotFoundError({ value: err })) return null;
    throw err;
  }
}

/** La imagen vigente (JPG o PNG) de ese lugar; `null` si no hay ninguna. La URL lleva `?v=` para no usar la caché. */
export async function findDiskImage(input: DiskImageLocationInput): Promise<LevelImage | null> {
  const { subdir, basename } = input.location;
  for (const mimeType of DISK_IMAGE_MIME_TYPES) {
    const filename = diskImageFilename({ basename, mimeType });
    const filePath = path.join(resolveUploadsPath({ subdir }), filename);
    const mtime = await modifiedAt({ filePath });
    if (mtime) return { path: filePath, filename, mimeType, url: `/uploads/${subdir}/${filename}?v=${mtime.getTime()}` };
  }
  return null;
}

/** Borra los archivos de esa imagen en los formatos dados (no falla si no había). */
async function removeFormats(input: DiskImageFormatsInput): Promise<void> {
  const { subdir, basename } = input.location;
  await Promise.all(
    input.mimeTypes.map((mimeType) =>
      fs.rm(path.join(resolveUploadsPath({ subdir }), diskImageFilename({ basename, mimeType })), { force: true })
    )
  );
}

/** Borra la imagen de ese lugar en todos sus formatos (no falla si no había). */
export async function removeDiskImage(input: DiskImageLocationInput): Promise<void> {
  await removeFormats({ location: input.location, mimeTypes: DISK_IMAGE_MIME_TYPES });
}

/**
 * Reemplaza la imagen: escribe la nueva y luego borra la del otro formato, para que solo quede una vigente y nunca
 * haya un momento sin imagen.
 */
export async function saveDiskImage(input: DiskImageSaveInput): Promise<LevelImage> {
  const { location, buffer, mimeType } = input;
  const dir = resolveUploadsPath({ subdir: location.subdir });
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, diskImageFilename({ basename: location.basename, mimeType })), buffer);
  await removeFormats({ location, mimeTypes: DISK_IMAGE_MIME_TYPES.filter((other) => other !== mimeType) });
  const saved = await findDiskImage({ location });
  // Recién escrita: si no aparece es falla del disco, no del operador (sube como 500).
  if (!saved) throw new Error(`[diskImage] no se encontró la imagen recién guardada en ${dir}`);
  return saved;
}
