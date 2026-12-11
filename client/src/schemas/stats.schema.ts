// Schema de Zod de lo que manda el servidor a la pantalla de Estadísticas (`GET /api/stats/prospectos`, spec-12): el
// rango, los totales, los conteos por estado/intención/verificación y el detalle por conversación. Sus types salen con
// `z.output` en types/stats.types.ts.
import { z } from 'zod';

/** Una fila de conteo: la clave, su etiqueta para mostrar y cuántas conversaciones. */
export const statsCountRowSchema = z.object({ key: z.string(), label: z.string(), count: z.number() });

/** Una conversación en el detalle: su estado, intención y fechas (ISO). */
export const prospectStatsItemSchema = z.object({
  waId: z.string(),
  verificationStatus: z.string(),
  lastStage: z.string(),
  lastIntent: z.string(),
  lastUserInteractionAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string()
});

/** Respuesta completa de las estadísticas. */
export const prospectStatsSchema = z.object({
  range: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
  totals: z.object({ prospects: z.number(), sinVerificar: z.number() }),
  counts: z.object({
    byLastStage: z.array(statsCountRowSchema),
    byLastIntent: z.array(statsCountRowSchema),
    byVerificationStatus: z.array(statsCountRowSchema)
  }),
  items: z.array(prospectStatsItemSchema),
  /** El detalle se recortó a las más recientes (spec-49); los totales y conteos sí cuentan todas. */
  itemsTruncated: z.boolean()
});
