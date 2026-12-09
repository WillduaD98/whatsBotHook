// Punto del mapa como sale al panel (spec-28): de un subdocumento de Mongo (`GeoPointSchema`) solo se copian `lat` y
// `lng`, nada más del documento. Una sola copia para el centro de una zona, la ubicación del negocio y la de un
// mensaje. Puro, sin BD.
import type { GeoPoint, GeoPointInput, OptionalGeoPointInput } from "../types/coverage.types.js";

/** El punto con solo `lat` y `lng`: un objeto plano nuevo, sin lo que traiga el subdocumento. */
export function copyGeoPoint(input: GeoPointInput): GeoPoint {
  const { point } = input;
  return { lat: point.lat, lng: point.lng };
}

/**
 * Igual que `copyGeoPoint` para un punto que puede no estar: `null` si no está. Lo usan la ficha del embudo
 * (`businessLocation`) y el DTO del mensaje (`location`).
 */
export function toGeoPointOrNull(input: OptionalGeoPointInput): GeoPoint | null {
  const { point } = input;
  return point ? copyGeoPoint({ point }) : null;
}
