// Types de las imágenes JPG/PNG que el panel sube al disco del server y se sirven como estático de uploads/ (la del
// gancho y las de los niveles, spec-55 E1): dónde vive cada una y las entradas de sus funciones. Solo types (§2).
import type { HookImageMimeType } from "./piloto.types.js";

/**
 * Dónde vive una imagen: su carpeta dentro de uploads/ (p. ej. "piloto" o "piloto/niveles") y su nombre sin extensión
 * (la extensión sale del formato). Nunca se arma con texto del cliente: lo arma el servidor.
 */
export type DiskImageLocation = {
  subdir: string;
  basename: string;
};

/** Entrada de las funciones que buscan o borran una imagen: dónde vive. */
export type DiskImageLocationInput = {
  location: DiskImageLocation;
};

/** Entrada de `saveDiskImage`: dónde vive, los bytes que subió el operador y su formato (ya validado). */
export type DiskImageSaveInput = DiskImageLocationInput & {
  buffer: Buffer;
  mimeType: HookImageMimeType;
};

/** Entrada del borrado de algunos formatos de una imagen: dónde vive y qué formatos se borran. */
export type DiskImageFormatsInput = DiskImageLocationInput & {
  mimeTypes: readonly HookImageMimeType[];
};

/** Entrada del nombre del archivo de una imagen: su nombre sin extensión y su formato. */
export type DiskImageFilenameInput = {
  basename: string;
  mimeType: HookImageMimeType;
};

/** Entrada de `modifiedAt`: la ruta del archivo en el disco del server. */
export type DiskImagePathInput = {
  filePath: string;
};
