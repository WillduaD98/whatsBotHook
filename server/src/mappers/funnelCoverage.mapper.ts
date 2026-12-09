// Ciudad y zona de cobertura de las tarjetas del embudo (spec-32): qué zonas pedir (una sola vez por tablero), qué
// ciudades del catálogo pedir para ellas y, por teléfono, la ciudad de la zona donde cayó su ubicación (o la que eligió)
// y el nombre de la zona, y cómo salen al panel con el punto de su negocio. Puro, sin BD.
import type { ProspectPlace } from "../types/coverageNames.types.js";
import type {
  FunnelCoverageCirclesInput,
  FunnelCoverageDetailDto,
  FunnelCoverageDetailInput,
  FunnelCoverageZone,
  FunnelCoverageZoneInput,
  FunnelCoverageZonesInput,
  FunnelMatchedCirclesInput
} from "../types/funnelBoard.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { cityNameOf } from "./coverageNames.mapper.js";
import { toGeoPointOrNull } from "./geoPoint.mapper.js";

/** Ids (en texto, sin repetir) de las zonas donde cayeron esos prospectos, para leerlas en una sola consulta. */
export function matchedCircleIdsOf(input: FunnelMatchedCirclesInput): string[] {
  const ids = input.prospects.flatMap((prospect) => (prospect.matchedCircleId ? [String(prospect.matchedCircleId)] : []));
  return [...new Set(ids)];
}

/** La ciudad de cada zona como "lugar" del catálogo, para pedir su nombre junto con las ciudades elegidas. */
export function circlePlacesOf(input: FunnelCoverageCirclesInput): ProspectPlace[] {
  return input.circles.map((circle) => ({ cityId: circle.cityId }));
}

/** Ciudad y zona de quien todavía no manda su ubicación: las dos `null` (spec-32, caso de borde a). */
const NO_LOCATION_ZONE: FunnelCoverageZone = { cityName: null, zoneName: null };

/**
 * Ciudad y zona de un prospecto: sin ubicación, las dos `null` (caso a); si cayó en una zona leída, su nombre y la
 * ciudad de esa zona (si no está en el catálogo, la que eligió); si no cayó en una o ya no existe, la ciudad que eligió
 * y zona `null`.
 */
function coverageZoneOf(input: FunnelCoverageZoneInput): FunnelCoverageZone {
  const { prospect, circlesById, names } = input;
  if (!prospect.location) return NO_LOCATION_ZONE;
  const chosenCityName = cityNameOf({ place: prospect, names });
  const circle = prospect.matchedCircleId ? circlesById.get(String(prospect.matchedCircleId)) : undefined;
  if (!circle) return { cityName: chosenCityName, zoneName: null };
  return { cityName: cityNameOf({ place: { cityId: circle.cityId }, names }) ?? chosenCityName, zoneName: circle.name };
}

/**
 * La línea de cobertura del detalle de la tarjeta: su ciudad y zona (`null` si no tiene; las dos `null` sin ubicación)
 * y el punto de su negocio, solo `lat` y `lng` (`null` si todavía no lo manda).
 */
export function toCoverageDetailDto(input: FunnelCoverageDetailInput): FunnelCoverageDetailDto {
  const { prospect, coverage } = input;
  return {
    coverageCityName: coverage?.cityName ?? null,
    coverageZoneName: coverage?.zoneName ?? null,
    businessLocation: toGeoPointOrNull({ point: prospect.location })
  };
}

/** La ciudad y la zona de cobertura de cada prospecto leído, por teléfono. */
export function toCoverageZonesByWaId(input: FunnelCoverageZonesInput): ReadonlyMap<WaId, FunnelCoverageZone> {
  const { prospects, circles, names } = input;
  const circlesById = new Map(circles.map((circle) => [String(circle._id), circle]));
  return new Map(prospects.map((prospect) => [prospect.waId, coverageZoneOf({ prospect, circlesById, names })]));
}
