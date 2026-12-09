// Schema de Zod de lo que manda el servidor al aviso de la limpieza de prospectos inactivos (spec-34): si el borrado
// está encendido, cuántos se borrarán en los próximos 7 días y cuántos por etapa del embudo. Sus types salen con
// `z.output` en types/funnelPurge.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { FUNNEL_PURGE_NO_STAGE } from '../lib/funnelPurgeStage';
import { funnelStageSchema } from './funnel.schema';

/** Etapa de un conteo: una del embudo, o `FUNNEL_PURGE_NO_STAGE` para quien no tiene tarjeta. */
export const funnelPurgeStageSchema = z.union([funnelStageSchema, z.literal(FUNNEL_PURGE_NO_STAGE)]);

/** Respuesta de `GET /api/funnel-purge/preview`. */
export const funnelPurgePreviewSchema = z.object({
  enabled: z.boolean(),
  total: z.number().int().nonnegative(),
  byStage: z.array(z.object({ stage: funnelPurgeStageSchema, count: z.number().int().nonnegative() }))
});
