// Arranque y cierre que comparten los scripts de mantenimiento de la BD (spec-45b; lo usan el acomodo del embudo y
// destrabar citas): lee `--apply` (sin él, en seco), conecta a Mongo, corre el trabajo y desconecta aunque falle. Si
// falla, lo loguea con el error saneado (sin PII, §22) y deja el código de salida en 1.
import mongoose from "mongoose";
import { env } from "../config/env.js";
import type { MongoScriptRunInput } from "../types/script.types.js";
import { toSafeErrorFields } from "../utils/safeError.js";

/** Argumento que hace que un script escriba; sin él, solo cuenta. */
const APPLY_FLAG = "--apply";

/** Conecta, corre el trabajo (en seco salvo `--apply`) y siempre desconecta. */
async function connectAndRun(input: MongoScriptRunInput): Promise<void> {
  const apply = process.argv.includes(APPLY_FLAG);
  await mongoose.connect(env.MONGODB_URI);
  try {
    await input.task({ apply });
  } finally {
    await mongoose.disconnect();
  }
}

/** Corre el script; si falla, lo loguea sin PII y sale con código 1 (nunca lanza). */
export async function runMongoScript(input: MongoScriptRunInput): Promise<void> {
  try {
    await connectAndRun(input);
  } catch (error: unknown) {
    input.log.error(input.failMessage, { error: toSafeErrorFields(error) });
    process.exitCode = 1;
  }
}
