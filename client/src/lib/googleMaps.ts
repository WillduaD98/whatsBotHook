// Clave de Google Maps del panel (spec-10, decisión 2 de WD): se lee de `import.meta.env` solo aquí y se valida con
// Zod. La pone WD en su `.env`/Render como `VITE_GOOGLE_MAPS_API_KEY` (restringida al dominio del panel). Nadie lee
// ni edita archivos `.env*`.
import { googleMapsKeySchema } from '../schemas/coverage.schema';

/** La clave, o `null` si no está configurada (la pantalla muestra un aviso en lugar del mapa). */
export function readGoogleMapsKey(): string | null {
  const parsed = googleMapsKeySchema.safeParse(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  return parsed.success ? parsed.data : null;
}
