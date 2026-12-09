// Types de Google Maps en el panel (spec-28): la entrada del link "Ver en mapa" que abre un punto exacto. Solo types
// (§25).
import type { GeoPoint } from './coverage.types';

/** Entrada de `googleMapsPointUrl`: el punto que se abre en Google Maps (la ubicación que mandó el cliente). */
export type GoogleMapsPointInput = {
  point: GeoPoint;
};
