// Carpetas de media al arrancar (spec-61): con un disco nuevo y vacío, crea la carpeta privada de la media de clientes
// y las subcarpetas públicas de marketing. Es idempotente (no toca lo que ya existe) y, si el disco no deja escribir,
// truena al arrancar y no con el primer comprobante. Sin datos de clientes en el error: solo rutas del server.
import fs from "fs/promises";
import path from "path";
import type { MediaFoldersInput } from "../types/path.types.js";

/** Crea, si faltan, la carpeta privada y las subcarpetas públicas de `uploads/`. Si no puede, lanza (el server no arranca). */
export async function ensureMediaFolders(input: MediaFoldersInput): Promise<void> {
  const publicFolders = input.publicSubdirs.map((subdir) => path.join(input.uploadsPath, subdir));
  await Promise.all([input.privateMediaPath, ...publicFolders].map((folder) => fs.mkdir(folder, { recursive: true })));
}
