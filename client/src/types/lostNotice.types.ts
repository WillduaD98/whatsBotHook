// Types del aviso de "No cumplió condiciones" en "Mover a…" (spec-44): lo que manda el servidor (de sus schemas de
// Zod), la entrada del texto de lib/lostNotice.ts y la de `confirm` del hook. Van aparte de funnel.types.ts (legado
// de más de 300 líneas). Solo types (§25).
import type { z } from 'zod';
import type { funnelMoveResultSchema, lostNoticeSchema } from '../schemas/lostNotice.schema';

/** El aviso: si salió, no salió (y por qué, con el code y el título de Meta si lo rechazó) o no se pidió. */
export type LostNoticeDto = z.output<typeof lostNoticeSchema>;

/** Respuesta de "Mover a…": la ficha ya movida y el aviso (`null` si el movimiento no lo lleva). */
export type FunnelMoveResultDto = z.output<typeof funnelMoveResultSchema>;

/** Entrada de `lostNoticeText`: el aviso que regresó el servidor. */
export type LostNoticeTextInput = {
  notice: LostNoticeDto | null;
};

/**
 * Entrada de `confirm` de "Mover a…": si se le avisa por WhatsApp (`true`, solo con "No cumplió condiciones"), si se
 * mueve sin avisar (`false`) o si el movimiento no pregunta (`null`).
 */
export type FunnelMoveConfirmInput = {
  notify: boolean | null;
};
