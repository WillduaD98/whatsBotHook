// Schemas de Zod de lo que manda el servidor a la pantalla "Solicitudes por confirmar" (spec-12): la lista de
// solicitudes POR_CONFIRMAR y la respuesta de "Cita confirmada". Sus types salen con `z.output` en
// types/prospect.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { coverageKindSchema } from './coverage.schema';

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

/** Una solicitud por confirmar como la manda el servidor. */
export const pendingProspectSchema = z.object({
  id: z.string(),
  waId: z.string(),
  fullName: z.string().nullable(),
  campaignKeyword: z.string().nullable(),
  stateName: z.string().nullable(),
  cityName: z.string().nullable(),
  coverageKind: coverageKindSchema.nullable(),
  flags: z.array(prospectFlagSchema),
  businessDescription: z.string().nullable(),
  openDays: openDaysSchema.nullable(),
  amount: z.number().nullable(),
  termWeeks: z.number().nullable(),
  weeklyPayment: z.number().nullable(),
  businessPhotos: z.array(prospectFileSchema),
  addressProof: prospectFileSchema.nullable(),
  submittedAt: z.string().nullable(),
  lastUserInteractionAt: z.string().nullable()
});

/** Respuesta de `GET /api/prospects/pending`: las que se muestran (hasta el tope) y cuántas hay en total. */
export const pendingProspectListSchema = z.object({
  items: z.array(pendingProspectSchema),
  total: z.number().int().nonnegative()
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
