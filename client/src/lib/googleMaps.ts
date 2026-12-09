// Google Maps en el panel: la clave del mapa de Cobertura (spec-10, decisión 2 de WD), que se lee de `import.meta.env`
// solo aquí y se valida con Zod, y el link "Ver en mapa" a un punto exacto (spec-28), que no usa la clave. La clave la
// pone WD en su `.env`/Render como `VITE_GOOGLE_MAPS_API_KEY` (restringida al dominio del panel). Nadie lee ni edita
// archivos `.env*`.
import { googleMapsKeySchema } from '../schemas/coverage.schema';
import type { GoogleMapsPointInput } from '../types/googleMaps.types';

/**
 * Búsqueda pública de Google Maps (URL documentada "Maps URLs", sin llave): con `query=<lat>,<lng>` abre el mapa en ese
 * punto. Google recibe el punto solo cuando alguien le da clic al link.
 */
const GOOGLE_MAPS_SEARCH_URL = 'https://www.google.com/maps/search/';

/** Texto del link a Google Maps, igual en la ficha del embudo y en el chat (WD, spec-28). */
export const GOOGLE_MAPS_LINK_TEXT = 'Ver en mapa';

/** La clave, o `null` si no está configurada (la pantalla muestra un aviso en lugar del mapa). */
export function readGoogleMapsKey(): string | null {
  const parsed = googleMapsKeySchema.safeParse(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  return parsed.success ? parsed.data : null;
}

/**
 * El link "Ver en mapa" de un punto: `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`, armado con `URL` y
 * `URLSearchParams` (escapan la coma), sin concatenar a mano. Lo usan la ficha del embudo y el chat (spec-28).
 */
export function googleMapsPointUrl(input: GoogleMapsPointInput): string {
  const { lat, lng } = input.point;
  const url = new URL(GOOGLE_MAPS_SEARCH_URL);
  url.search = new URLSearchParams({ api: '1', query: `${lat},${lng}` }).toString();
  return url.toString();
}
