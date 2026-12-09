// Schemas de Zod de lo que manda el servidor a la pantalla "Cobertura" (spec-10): estados, ciudades, zonas, el árbol y
// el registro de cambios. La respuesta se revisa antes de usarla (§17); sus types salen con `z.output` en
// types/coverage.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';

/**
 * Tipos de zona (mismos que el servidor), en el orden del selector del panel: con cobertura, revisar por un asesor y
 * sin cobertura. Aquí el orden no es la prioridad (esa la decide el servidor).
 */
export const coverageKindSchema = z.enum(['CON_COBERTURA', 'REVISAR_ASESOR', 'SIN_COBERTURA']);

/**
 * Punto del mapa en grados decimales. Lo reusan el punto del negocio en la ficha del embudo y la ubicación de un
 * mensaje del chat (spec-28).
 */
export const geoPointSchema = z.object({ lat: z.number(), lng: z.number() });

/** Un estado como lo manda el servidor. */
export const coverageStateDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  active: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string()
});

/** Una ciudad como la manda el servidor. */
export const coverageCityDtoSchema = coverageStateDtoSchema.extend({ stateId: z.string() });

/** Una zona (círculo) como la manda el servidor; `googlePlaceId` puede no venir. */
export const coverageCircleDtoSchema = coverageStateDtoSchema.extend({
  cityId: z.string(),
  kind: coverageKindSchema,
  center: geoPointSchema,
  radiusMeters: z.number(),
  googlePlaceId: z.string().optional()
});

/** Respuesta de `GET /api/coverage`: cada estado con sus ciudades y cada ciudad con sus zonas. */
export const coverageTreeSchema = z.array(
  coverageStateDtoSchema.extend({
    cities: z.array(coverageCityDtoSchema.extend({ circles: z.array(coverageCircleDtoSchema) }))
  })
);

/** Respuesta de `GET /api/coverage/changes`: los últimos cambios, del más nuevo al más viejo. */
export const coverageChangeListSchema = z.array(
  z.object({
    id: z.string(),
    actor: z.string(),
    action: z.enum(['CREATE', 'UPDATE', 'ACTIVATE', 'DEACTIVATE']),
    entity: z.enum(['STATE', 'CITY', 'CIRCLE']),
    entityId: z.string(),
    summary: z.string(),
    at: z.string()
  })
);

/** Clave de Google Maps del panel (`VITE_GOOGLE_MAPS_API_KEY`): texto no vacío, o sin clave. */
export const googleMapsKeySchema = z.string().trim().min(1);
