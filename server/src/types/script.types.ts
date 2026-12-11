// Types de los scripts de mantenimiento que corre WD a mano (src/scripts/): la entrada del arranque y cierre que
// comparten. Solo types (§2).
import type { Logger } from "./logger.types.js";

/**
 * Entrada de `runMongoScript`: el logger del script, el texto del error si falla (sin PII) y el trabajo, que recibe
 * si se pidió escribir (`--apply`).
 */
export type MongoScriptRunInput = {
  log: Logger;
  failMessage: string;
  task: (input: MongoScriptTaskInput) => Promise<void>;
};

/** Entrada del trabajo de un script: `true` solo si se corrió con `-- --apply` (si no, va en seco). */
export type MongoScriptTaskInput = {
  apply: boolean;
};
