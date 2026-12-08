// Reporte de solo lectura de "no te entendí" (spec-23 paso 1): por semana, cuántos mensajes de texto terminaron en
// "no te entendí" y cuántos llegaron al 3.º, más una muestra anonimizada (dígitos largos tapados, sin waId ni nombre)
// para que WD la etiquete. No escribe en la BD; deja dos CSV en una carpeta fuera del repo. Lo corre WD con su entorno.
// Uso: cd server && npm run report:unknown -- --out ~/Desktop/reporte-no-entendi [--since 2026-11-01]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { readUnknownReportArgs, UNKNOWN_REPORT_USAGE } from "../mappers/unknownReportArgs.mapper.js";
import { toUnknownSampleCsvRows, toUnknownSummaryCsvRows } from "../mappers/unknownReport.mapper.js";
import { readUnknownReportData } from "../services/unknownReport.service.js";
import { UNKNOWN_SAMPLE_FILE_NAME, UNKNOWN_SUMMARY_FILE_NAME } from "../shared/unknownReport.constants.js";
import type { UnknownReportArgs } from "../types/unknownReport.types.js";
import { serializeCsv } from "../utils/csv.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("unknown-report");

/** Raíz del repo (este archivo está en server/src/scripts/): `--out` no puede quedar dentro. */
const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Lee la BD, arma los dos CSV y los escribe en la carpeta de salida; loguea solo conteos. */
async function writeReport(input: UnknownReportArgs): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);
  try {
    const data = await readUnknownReportData({ since: input.since });
    const summaryRows = toUnknownSummaryCsvRows({ data });
    const sampleRows = toUnknownSampleCsvRows({ data });
    await mkdir(input.outFolder, { recursive: true });
    await Promise.all([
      writeFile(path.join(input.outFolder, UNKNOWN_SUMMARY_FILE_NAME), serializeCsv({ rows: summaryRows }), "utf8"),
      writeFile(path.join(input.outFolder, UNKNOWN_SAMPLE_FILE_NAME), serializeCsv({ rows: sampleRows }), "utf8")
    ]);
    log.info("Reporte de no te entendí listo", {
      unknownReplies: data.replies.length,
      incomingDays: data.incomingDays.length,
      sampleRows: sampleRows.length - 1,
      outFolder: input.outFolder
    });
  } finally {
    await mongoose.disconnect();
  }
}

/** Valida los argumentos (sin ellos, se niega y muestra el uso) y escribe el reporte. */
async function run(): Promise<void> {
  const parsed = readUnknownReportArgs({ argv: process.argv.slice(2), cwd: process.cwd(), repoRoot: REPO_ROOT });
  if (!parsed.ok) {
    log.error(parsed.reason, { usage: UNKNOWN_REPORT_USAGE });
    process.exitCode = 1;
    return;
  }
  await writeReport(parsed.args);
}

run().catch((error: unknown) => {
  log.error("El reporte de no te entendí falló", { error: toSafeErrorFields(error) });
  process.exitCode = 1;
});
