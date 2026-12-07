// Schemas de Zod de lo que manda el servidor a la pantalla del piloto (spec-08): la imagen del gancho y las citas de
// renovación (DTO de cita). Sus types salen con `z.output` en types/piloto.types.ts.
import { z } from 'zod';
import { RENOVACION_CITA_STATUS } from '../lib/citaStatus';

/** Respuesta de la imagen del gancho: su URL, o `null` si todavía no se sube. */
export const ganchoImagenSchema = z.object({ url: z.string().nullable() });

/** Una cita de renovación como la manda el servidor; `nombre` y `fechaCita` pueden no venir. */
export const renovacionCitaDtoSchema = z.object({
  id: z.string(),
  waId: z.string(),
  numeroCredito: z.string(),
  nombre: z.string().optional(),
  monto: z.number(),
  plazoSemanas: z.number(),
  cuotaSemanal: z.number(),
  fechaCita: z.string().optional(),
  status: z.enum(RENOVACION_CITA_STATUS),
  createdAt: z.string()
});

/** Respuesta de `GET /api/piloto/citas`: las citas y cuántas son. */
export const renovacionCitaListSchema = z.object({
  items: z.array(renovacionCitaDtoSchema),
  total: z.number()
});
