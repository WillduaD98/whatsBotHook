// Nombres de estado y ciudad del lugar que contestó un prospecto (spec-14 A5a, movidos tal cual del panel
// "Solicitudes por confirmar", §6): qué ids pedir al catálogo y qué nombre mostrar. Puro, sin BD.
import type {
  CoverageCatalogIds,
  CoverageNamesInput,
  ProspectPlaceNameInput,
  ProspectPlacesInput
} from "../types/coverageNames.types.js";

/** Ids de estado y ciudad elegidos de la lista (sin repetir), para pedir sus nombres. */
export function catalogIdsOf(input: ProspectPlacesInput): CoverageCatalogIds {
  const { places } = input;
  const stateIds = new Set(places.flatMap((place) => (place.stateId ? [String(place.stateId)] : [])));
  const cityIds = new Set(places.flatMap((place) => (place.cityId ? [String(place.cityId)] : [])));
  return { stateIds: [...stateIds], cityIds: [...cityIds] };
}

/** Nombre de cada estado o ciudad por su id en texto. */
export function namesById(input: CoverageNamesInput): ReadonlyMap<string, string> {
  return new Map(input.entries.map((entry) => [String(entry._id), entry.name]));
}

/** Estado: el nombre del catálogo si eligió uno de la lista; si escribió "Otro estado", su texto. */
export function stateNameOf(input: ProspectPlaceNameInput): string | null {
  const { place, names } = input;
  if (place.stateId) return names.stateNames.get(String(place.stateId)) ?? null;
  return place.otherStateText ?? null;
}

/** Ciudad: el nombre del catálogo si eligió una de la lista; si escribió "Otra ciudad", su texto. */
export function cityNameOf(input: ProspectPlaceNameInput): string | null {
  const { place, names } = input;
  if (place.cityId) return names.cityNames.get(String(place.cityId)) ?? null;
  return place.otherCityText ?? null;
}
