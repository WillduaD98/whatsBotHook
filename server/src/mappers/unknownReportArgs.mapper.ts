// Lectura pura de los argumentos del reporte de "no te entendí" (spec-23 paso 1, decisiones 1 y 4): `--out` es
// obligatorio y debe quedar fuera del repo (los archivos llevan texto de clientes); `--since YYYY-MM-DD` es opcional.
import path from "node:path";
import { parseArgs } from "node:util";
import type { UnknownReportArgsOutcome, UnknownReportArgvInput } from "../types/unknownReport.types.js";
import { startOfCalendarDayInMexico } from "../utils/fecha.js";
import { isInsideFolder } from "../utils/paths.js";

/** Cómo se corre el reporte; se muestra junto con el motivo cuando el script se niega. */
export const UNKNOWN_REPORT_USAGE =
  "Uso: cd server && npm run report:unknown -- --out <carpeta fuera del repo> [--since YYYY-MM-DD]";

/** Los argumentos del script ya validados, o el motivo para negarse. Un argumento desconocido también se rechaza. */
export function readUnknownReportArgs(input: UnknownReportArgvInput): UnknownReportArgsOutcome {
  let values: { out?: string; since?: string };
  try {
    ({ values } = parseArgs({ args: [...input.argv], options: { out: { type: "string" }, since: { type: "string" } } }));
  } catch {
    return { ok: false, reason: "Argumentos no válidos." };
  }
  if (!values.out) return { ok: false, reason: "Falta --out <carpeta>." };
  const outFolder = path.resolve(input.cwd, values.out);
  if (isInsideFolder({ folder: path.resolve(input.repoRoot), path: outFolder })) {
    return { ok: false, reason: "La carpeta de --out queda dentro del repo; usa una carpeta fuera de él." };
  }
  if (values.since === undefined) return { ok: true, args: { outFolder, since: null } };
  const since = startOfCalendarDayInMexico({ day: values.since });
  if (!since) return { ok: false, reason: "--since debe ser un día YYYY-MM-DD válido." };
  return { ok: true, args: { outFolder, since } };
}
