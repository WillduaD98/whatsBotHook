// Schemas de Zod de la respuesta de "Mover a…" con el aviso de "No cumplió condiciones" (spec-44): la ficha ya movida
// más `notice` (si el aviso salió, no salió y por qué, o no se pidió; `null` en otro movimiento). Van aparte de
// funnel.schema.ts para no pasarlo de 300 líneas. Sus types salen con `z.output` en types/lostNotice.types.ts.
import { z } from 'zod';
import { funnelLeadDetailSchema } from './funnel.schema';

/** El aviso como lo manda el servidor: siempre con las 4 llaves. */
export const lostNoticeSchema = z.object({
  status: z.enum(['SENT', 'NOT_SENT', 'SKIPPED']),
  reason: z.enum(['WINDOW_CLOSED', 'META_REJECTED', 'SEND_FAILED']).nullable(),
  metaCode: z.number().nullable(),
  metaTitle: z.string().nullable()
});

/** Respuesta de `POST /api/funnel/:id/move`: la ficha ya movida y el aviso (`null` si no aplica). */
export const funnelMoveResultSchema = funnelLeadDetailSchema.extend({
  notice: lostNoticeSchema.nullable()
});
