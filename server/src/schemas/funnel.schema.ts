// Schemas de Zod de lo que manda el panel al tablero del embudo (spec-14 tarea A, §17): la pestaña que pide, el body
// de "Mover a…" y el id de la conversación de "Atendido" y del detalle por conversación (spec-14 A4a y A5a).
// `z.object` descarta cualquier otra clave (lista blanca, §23 API3); el de "Mover a…" es estricto (spec-44). Que el
// movimiento esté permitido es regla nuestra y vive en mappers/funnel.mapper.ts.
import { z } from "zod";
import {
  FUNNEL_LOST_REASONS,
  FUNNEL_LOST_STAGE,
  FUNNEL_NOT_ELIGIBLE_REASON,
  FUNNEL_STAGES,
  FUNNEL_TABS
} from "../shared/funnel.constants.js";
import { isValidObjectId } from "mongoose";

/** Query de la lista del tablero: la pestaña (`prospectos`, `perdidos`, `clientes` o `asesor`). */
export const funnelBoardQuerySchema = z.object({ tab: z.enum(FUNNEL_TABS) });

/**
 * Body de "Mover a…": la etapa en que el panel vio la tarjeta (si ya cambió, 409), a cuál se mueve, si es a
 * `PERDIDO` el motivo y, solo con "No cumplió condiciones", si se le avisa por WhatsApp (`notify`, spec-44; sin él,
 * "Mover sin avisar"). Estricto: una llave de más, o `notify` con otro movimiento, es 400.
 */
export const funnelMoveBodySchema = z
  .object({
    from: z.enum(FUNNEL_STAGES),
    to: z.enum(FUNNEL_STAGES),
    lostReason: z.enum(FUNNEL_LOST_REASONS).optional(),
    notify: z.boolean().optional()
  })
  .strict()
  .refine((body) => body.notify === undefined || (body.to === FUNNEL_LOST_STAGE && body.lostReason === FUNNEL_NOT_ELIGIBLE_REASON));

/**
 * Parámetros de las rutas por conversación ("Atendido" y el detalle por conversación): su id, válido como id de Mongo
 * (misma regla que la ficha, A1).
 */
export const funnelConversationParamsSchema = z.object({
  conversationId: z.string().refine((value) => isValidObjectId(value))
});
