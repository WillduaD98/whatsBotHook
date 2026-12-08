// Lectura de los nombres de estado y ciudad del catálogo de cobertura para los lugares que contestaron los prospectos
// (spec-14 A5a, movida tal cual del panel "Solicitudes por confirmar", §6). Solo lee, en paralelo.
import { catalogIdsOf, namesById } from "../mappers/coverageNames.mapper.js";
import { CoverageCity } from "../models/CoverageCity.js";
import { CoverageState } from "../models/CoverageState.js";
import type { CoverageNameLean, CoverageNames, ProspectPlacesInput } from "../types/coverageNames.types.js";

/** Nombres de los estados y ciudades del catálogo que eligieron esos lugares (los de "Otro" no se buscan). */
export async function findCoverageNames(input: ProspectPlacesInput): Promise<CoverageNames> {
  const { stateIds, cityIds } = catalogIdsOf(input);
  const [states, cities] = await Promise.all([
    CoverageState.find({ _id: { $in: stateIds } }, { name: 1 }).lean<CoverageNameLean[]>(),
    CoverageCity.find({ _id: { $in: cityIds } }, { name: 1 }).lean<CoverageNameLean[]>()
  ]);
  return { stateNames: namesById({ entries: states }), cityNames: namesById({ entries: cities }) };
}
