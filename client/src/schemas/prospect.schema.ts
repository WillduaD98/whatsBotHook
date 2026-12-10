// Schemas de Zod de lo que manda el servidor de una solicitud (spec-12; desde spec-36 se ve y confirma en la ficha
// del embudo): sus respuestas a las preguntas, sus campos en la ficha y la respuesta de "Cita confirmada". Sus types
// salen con `z.output` en types/prospect.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (§4).
import { z } from 'zod';

/** Días que abre el negocio (N2), como los guarda el servidor; `OTROS_DIAS` ya no se ofrece, pero sigue en los viejos. */
export const openDaysSchema = z.enum([
  'TODOS_LOS_DIAS',
  'LUNES_A_SABADO',
  'LUNES_A_VIERNES',
  'CASI_TODOS_LOS_DIAS',
  'SOLO_FINES_DE_SEMANA',
  'NINGUNA',
  'OTROS_DIAS'
]);

/** Antigüedad del negocio (T3), como la guarda el servidor. */
export const businessAgeSchema = z.enum(['MENOS_6_MESES', 'DE_6_A_12_MESES', 'DE_1_A_3_ANOS', 'MAS_DE_3_ANOS']);

/** Marcas del expediente: no rechazan, avisan al equipo. */
export const prospectFlagSchema = z.enum(['NEGOCIO_MENOS_6_MESES', 'OTRA_ACTIVIDAD', 'UBICACION_FUERA_DE_CIUDAD', 'FOTO_REPETIDA']);

/** Una foto del negocio o el comprobante: la ruta privada (se pide con sesión) y su tipo real. */
export const prospectFileSchema = z.object({ mediaUrl: z.string(), kind: z.enum(['jpeg', 'png', 'webp', 'pdf']) });

/**
 * Los campos de una solicitud que muestra la ficha del embudo (spec-31), como los manda el servidor
 * (`ProspectApplicationFields`): id, nombre completo, marcas, fotos, comprobante y su último mensaje (para las 24 h).
 */
export const prospectApplicationFieldsSchema = z.object({
  id: z.string(),
  fullName: z.string().nullable(),
  flags: z.array(prospectFlagSchema),
  businessPhotos: z.array(prospectFileSchema),
  addressProof: prospectFileSchema.nullable(),
  lastUserInteractionAt: z.string().nullable()
});

/**
 * Error de `POST /api/prospects/:id/confirm` cuando C2 no salió y la solicitud volvió a pendiente (502
 * `PROSPECT_NOTIFY_FAILED`). Solo se revisa el código: el texto que se muestra es el aprobado, no el del servidor.
 */
export const prospectNotifyFailedSchema = z.object({
  code: z.literal('PROSPECT_NOTIFY_FAILED')
});

/** Respuesta de `POST /api/prospects/:id/confirm`: la solicitud ya con su visita confirmada. */
export const confirmedProspectSchema = z.object({
  id: z.string(),
  outcome: z.literal('CITA_CONFIRMADA'),
  visitDate: z.string().nullable(),
  confirmedBy: z.string().nullable(),
  confirmedAt: z.string().nullable()
});
