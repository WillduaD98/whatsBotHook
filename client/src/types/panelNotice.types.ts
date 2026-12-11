// Types del aviso automático por WhatsApp de un cambio hecho en el panel: "No cumplió condiciones" en "Mover a…"
// (spec-44) y "Reagendar" (spec-45). Lo que manda el servidor (de sus schemas de Zod), la entrada del texto de
// lib/panelNotice.ts, la de `confirm` de "Mover a…" y el recuadro que muestra el texto. Van aparte de funnel.types.ts
// (legado de más de 300 líneas). Solo types (§25).
import type { z } from 'zod';
import type { funnelMoveResultSchema, panelNoticeSchema, visitWithNoticeSchema } from '../schemas/panelNotice.schema';

/** El aviso: si salió, no salió (y por qué, con el code y el título de Meta si lo rechazó) o no se pidió. */
export type PanelNoticeDto = z.output<typeof panelNoticeSchema>;

/** Respuesta de "Mover a…": la ficha ya movida y el aviso (`null` si el movimiento no lo lleva). */
export type FunnelMoveResultDto = z.output<typeof funnelMoveResultSchema>;

/** Respuesta de "Cita confirmada" (spec-48) y de "Reagendar": la solicitud con su día y el aviso. */
export type VisitWithNoticeDto = z.output<typeof visitWithNoticeSchema>;

/**
 * Entrada de `panelNoticeText`: el aviso que regresó el servidor y qué se hizo, al inicio del texto ("Movido a
 * Perdido", "Cita cambiada al jueves 10 de diciembre").
 */
export type PanelNoticeTextInput = {
  notice: PanelNoticeDto | null;
  action: string;
};

/**
 * Entrada de `confirm` de "Mover a…": si se le avisa por WhatsApp (`true`, solo con "No cumplió condiciones"), si se
 * mueve sin avisar (`false`) o si el movimiento no pregunta (`null`).
 */
export type FunnelMoveConfirmInput = {
  notify: boolean | null;
};

/** El texto del aviso que queda a la vista (`null` si no hay) y cerrarlo. */
export type PanelNoticeState = {
  noticeText: string | null;
  dismissNotice: () => void;
};

/** Props del recuadro del aviso: el estado de "Mover a…" o de "Reagendar". */
export type PanelNoticeBannerProps = {
  notice: PanelNoticeState;
};
