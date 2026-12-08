// Types de los nombres de estado y ciudad del lugar que contestó un prospecto (compartidos por "Solicitudes por
// confirmar" y la ficha del embudo, spec-14 A5a): lo que se lee del catálogo de cobertura y cómo se busca. Solo types (§2).
import type { CoverageStateLean } from "./coverage.types.js";
import type { ProspectLean } from "./prospect.types.js";

/** Nombre de un estado o ciudad de la cobertura. */
export type CoverageNameLean = Pick<CoverageStateLean, "_id" | "name">;

/** Entrada de `namesById`: estados o ciudades con su nombre. */
export type CoverageNamesInput = {
  entries: CoverageNameLean[];
};

/** Ids (en texto, sin repetir) de los estados y ciudades elegidos de la lista, para pedir sus nombres. */
export type CoverageCatalogIds = {
  stateIds: string[];
  cityIds: string[];
};

/** Nombre de cada estado y de cada ciudad, por su id en texto. */
export type CoverageNames = {
  stateNames: ReadonlyMap<string, string>;
  cityNames: ReadonlyMap<string, string>;
};

/** Lo que contestó el prospecto de su lugar: el estado y la ciudad del catálogo, o el texto de "Otro". */
export type ProspectPlace = Pick<ProspectLean, "stateId" | "cityId" | "otherStateText" | "otherCityText">;

/** Entrada de `catalogIdsOf` y `findCoverageNames`: los lugares de los que se quieren los nombres. */
export type ProspectPlacesInput = {
  places: ProspectPlace[];
};

/** Entrada de `stateNameOf` y `cityNameOf`: el lugar de un prospecto y los nombres ya leídos del catálogo. */
export type ProspectPlaceNameInput = {
  place: ProspectPlace;
  names: CoverageNames;
};
