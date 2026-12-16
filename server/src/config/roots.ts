// Raíces fijas del código en disco: la carpeta `server/` y la raíz del repo, calculadas desde este archivo. No leen
// variables de entorno, así que las puede usar la validación del env (spec-61: MEDIA_ROOT no puede quedar dentro del
// repo) sin un ciclo con config/paths.
import path from "path";
import { fileURLToPath } from "url";

/** Carpeta de este archivo (`src/config` o `dist/config`). */
const configDir = path.dirname(fileURLToPath(import.meta.url));

/** La carpeta `server/` del repo. */
export const serverRoot = path.resolve(configDir, "../..");

/** La raíz del repo (donde viven `server/` y `client/`). */
export const repoRoot = path.resolve(serverRoot, "..");
