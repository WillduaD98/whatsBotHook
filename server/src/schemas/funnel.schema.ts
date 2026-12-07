// Schemas de Zod de lo que manda el panel al tablero del embudo (spec-14 tarea A, §17): la pestaña que pide y el body
// de "Mover a…". `z.object` descarta cualquier otra clave (lista blanca, §23 API3). Que el movimiento esté permitido
// es regla nuestra y vive en mappers/funnel.mapper.ts.
import { z } from "zod";
import { FUNNEL_LOST_REASONS, FUNNEL_STAGES, FUNNEL_TABS } from "../shared/funnel.constants.js";

/** Query de la lista del tablero: la pestaña (`prospectos`, `perdidos`, `clientes` o `asesor`). */
export const funnelBoardQuerySchema = z.object({ tab: z.enum(FUNNEL_TABS) });

/**
 * Body de "Mover a…": la etapa en que el panel vio la tarjeta (si ya cambió, 409), a cuál se mueve y, si es a
 * `PERDIDO`, el motivo.
 */
export const funnelMoveBodySchema = z.object({
  from: z.enum(FUNNEL_STAGES),
  to: z.enum(FUNNEL_STAGES),
  lostReason: z.enum(FUNNEL_LOST_REASONS).optional()
});
