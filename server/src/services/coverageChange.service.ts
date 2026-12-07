// Registro de cambios de la cobertura (spec-10, WD P1): se escribe después de cada cambio que se hizo y se lista para
// el panel (los últimos 200). Solo se escribe; nunca se edita ni se borra.
import { CoverageChange } from "../models/CoverageChange.js";
import { MAX_COVERAGE_CHANGES_PANEL } from "../shared/limits.constants.js";
import type { CoverageChangeLean, CoverageChangeRecordsInput } from "../types/coverage.types.js";

/** Guarda los cambios (en orden), con la hora del servidor. */
export async function recordCoverageChanges(input: CoverageChangeRecordsInput): Promise<void> {
  for (const record of input.records) {
    await CoverageChange.create({ ...record, at: new Date() });
  }
}

/** Los últimos 200 cambios, del más nuevo al más viejo. */
export async function listCoverageChanges(): Promise<CoverageChangeLean[]> {
  return CoverageChange.find({}).sort({ at: -1 }).limit(MAX_COVERAGE_CHANGES_PANEL).lean<CoverageChangeLean[]>();
}
