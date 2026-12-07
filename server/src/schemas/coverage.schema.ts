// Schemas de Zod de lo que manda el panel al administrar la cobertura (spec-10): altas y cambios de estado, ciudad y
// zona. `z.object` descarta cualquier otra clave (lista blanca, §23 API3). El rango del radio y "al menos un campo"
// son reglas nuestras con su mensaje y viven en coverageRequest.mapper.
import { z } from "zod";
import { COVERAGE_KINDS_BY_PRIORITY } from "../shared/coverage.constants.js";
import { MAX_COVERAGE_NAME_LENGTH, MAX_GOOGLE_PLACE_ID_LENGTH } from "../shared/limits.constants.js";

/** Latitud válida en grados (rango geográfico, no un límite del negocio). */
const LATITUDE_DEGREES = 90;

/** Longitud válida en grados (rango geográfico, no un límite del negocio). */
const LONGITUDE_DEGREES = 180;

/** Nombre de un estado, ciudad o zona: sin espacios a los lados, no vacío, hasta 60 caracteres. */
const coverageNameSchema = z.string().trim().min(1).max(MAX_COVERAGE_NAME_LENGTH);

/** Punto del mapa en grados decimales. */
const geoPointSchema = z.object({
  lat: z.number().min(-LATITUDE_DEGREES).max(LATITUDE_DEGREES),
  lng: z.number().min(-LONGITUDE_DEGREES).max(LONGITUDE_DEGREES)
});

/** Tipo de zona: con cobertura, revisar por un asesor o sin cobertura. */
const coverageKindSchema = z.enum(COVERAGE_KINDS_BY_PRIORITY);

/** `place_id` de Google (opcional; se puede guardar para siempre, regla de 30 días). */
const googlePlaceIdSchema = z.string().trim().min(1).max(MAX_GOOGLE_PLACE_ID_LENGTH);

/** Body del alta de un estado o una ciudad. */
export const coverageAreaCreateBodySchema = z.object({ name: coverageNameSchema });

/** Body del cambio de un estado o una ciudad: nombre y/o activo. */
export const coverageAreaPatchBodySchema = z.object({
  name: coverageNameSchema.optional(),
  active: z.boolean().optional()
});

/** Body del alta de una zona. El radio se revisa aparte (mensaje propio de rango). */
export const coverageCircleCreateBodySchema = z.object({
  name: coverageNameSchema,
  kind: coverageKindSchema,
  center: geoPointSchema,
  radiusMeters: z.number(),
  googlePlaceId: googlePlaceIdSchema.optional()
});

/** Body del cambio de una zona: cualquiera de sus campos y/o activo. */
export const coverageCirclePatchBodySchema = coverageCircleCreateBodySchema.partial().extend({
  active: z.boolean().optional()
});
