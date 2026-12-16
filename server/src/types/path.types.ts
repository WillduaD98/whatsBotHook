// Types de las rutas de archivos: las funciones de `utils/paths.ts` (spec-23), las carpetas de media en disco de
// config/paths (con o sin MEDIA_ROOT, spec-61), el arranque que las crea y el estático de marketing. Solo types (§2).
import type { Express } from "express";
import type { PUBLIC_UPLOAD_SUBDIRS } from "../shared/uploads.constants.js";

/** Entrada de `isInsideFolder`: la carpeta y la ruta a revisar, las dos absolutas. */
export type FolderContainsInput = {
  folder: string;
  path: string;
};

/** Una subcarpeta pública de marketing de `uploads/` (spec-00-F1). */
export type PublicUploadSubdir = (typeof PUBLIC_UPLOAD_SUBDIRS)[number];

/** Entrada de `resolveUploadsPath`: la subcarpeta de `uploads/` (p. ej. "template" o "piloto"). */
export type UploadsSubdirInput = {
  subdir: string;
};

/**
 * Entrada de `ensureMediaFolders` (spec-61): la carpeta privada de la media de clientes, la raíz de `uploads/` y sus
 * subcarpetas públicas, que el arranque crea si faltan.
 */
export type MediaFoldersInput = {
  privateMediaPath: string;
  uploadsPath: string;
  publicSubdirs: readonly PublicUploadSubdir[];
};

/** Las dos raíces de `uploads/`: la que se escribe (el disco con MEDIA_ROOT) y la copia del repo, de solo lectura. */
export type UploadRoots = {
  uploadsPath: string;
  repoUploadsPath: string;
};

/** Entrada de las carpetas que sirven una subcarpeta pública: las dos raíces y la subcarpeta. */
export type PublicUploadDirsInput = UploadRoots & {
  subdir: PublicUploadSubdir;
};

/** Entrada de `mountPublicUploads`: la app y las dos raíces de `uploads/`. */
export type PublicUploadsMountInput = UploadRoots & {
  app: Express;
};

/** Entrada de `mountClientSpa`: la app. */
export type ClientSpaMountInput = {
  app: Express;
};
