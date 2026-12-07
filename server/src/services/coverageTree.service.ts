// Lecturas de la cobertura configurada (spec-10): todo para el árbol del panel (activos e inactivos) y solo lo activo
// para el bot de prospectos (spec-11). Tres consultas independientes, en paralelo (§12).
import { CoverageCircle } from "../models/CoverageCircle.js";
import { CoverageCity } from "../models/CoverageCity.js";
import { CoverageState } from "../models/CoverageState.js";
import type {
  ActiveCoverage,
  CoverageCircleLean,
  CoverageCityLean,
  CoverageQueryInput,
  CoverageStateLean,
  CoverageTreeInput
} from "../types/coverage.types.js";

/** Estados, ciudades y zonas que cumplen el filtro, cada lista con el mismo orden. */
async function findCoverage(input: CoverageQueryInput): Promise<CoverageTreeInput> {
  const { filter, sort } = input;
  const [states, cities, circles] = await Promise.all([
    CoverageState.find(filter).sort(sort).lean<CoverageStateLean[]>(),
    CoverageCity.find(filter).sort(sort).lean<CoverageCityLean[]>(),
    CoverageCircle.find(filter).sort(sort).lean<CoverageCircleLean[]>()
  ]);
  return { states, cities, circles };
}

/** Estados, ciudades y zonas guardados, cada lista ordenada por nombre. */
export async function listCoverage(): Promise<CoverageTreeInput> {
  return findCoverage({ filter: {}, sort: { name: 1 } });
}

/**
 * Estados, ciudades y zonas activos, cada uno por sí mismo (que su estado o ciudad también lo esté lo decide el
 * mapper del bot). En orden alfabético por el nombre normalizado (sin acentos ni mayúsculas), como los ve el prospecto.
 */
export async function loadActiveCoverage(): Promise<ActiveCoverage> {
  return findCoverage({ filter: { active: true }, sort: { nameKey: 1 } });
}
