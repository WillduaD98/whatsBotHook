// Schemas de Zod del aviso automático por WhatsApp de un cambio hecho en el panel: la respuesta de "Mover a…" con el
// aviso de "No cumplió condiciones" (spec-44), la de "Reagendar" (spec-45) y la de "Cita confirmada" (spec-48). Van
// aparte de funnel.schema.ts para no pasarlo de 300 líneas. Sus types salen con `z.output` en
// types/panelNotice.types.ts.
import { z } from 'zod';
import { funnelLeadDetailSchema } from './funnel.schema';
import { confirmedProspectSchema } from './prospect.schema';

/** El aviso como lo manda el servidor: siempre con las 4 llaves. */
export const panelNoticeSchema = z.object({
  status: z.enum(['SENT', 'NOT_SENT', 'SKIPPED']),
  reason: z.enum(['WINDOW_CLOSED', 'META_REJECTED', 'SEND_FAILED']).nullable(),
  metaCode: z.number().nullable(),
  metaTitle: z.string().nullable()
});

/** Respuesta de `POST /api/funnel/:id/move`: la ficha ya movida y el aviso (`null` si no aplica). */
export const funnelMoveResultSchema = funnelLeadDetailSchema.extend({
  notice: panelNoticeSchema.nullable()
});

/**
 * Respuesta de `POST /api/prospects/:id/confirm` (con C2, spec-48) y de `.../reschedule` (spec-45): la solicitud con
 * su día y el aviso.
 */
export const visitWithNoticeSchema = confirmedProspectSchema.extend({
  notice: panelNoticeSchema
});
