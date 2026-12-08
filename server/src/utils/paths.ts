// Helpers puros de rutas de archivo (spec-23): sin tocar el disco, solo comparan rutas ya resueltas.
import path from "node:path";
import type { FolderContainsInput } from "../types/path.types.js";

/**
 * La ruta es la carpeta misma o queda dentro de ella (en cualquier nivel). Las dos deben venir absolutas
 * (`path.resolve`). Lo usa el reporte de "no te entendí" para no escribir datos de clientes dentro del repo.
 */
export function isInsideFolder(input: FolderContainsInput): boolean {
  const relative = path.relative(input.folder, input.path);
  const goesUp = relative === ".." || relative.startsWith(`..${path.sep}`);
  return !goesUp && !path.isAbsolute(relative);
}
