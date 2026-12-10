// Aviso de "No cumplió condiciones" en "Mover a…" (spec-44): cuándo pregunta el diálogo si se le avisa por WhatsApp,
// los textos de sus dos botones y el texto que se muestra después según lo que regresó el servidor (textos de WD).
import type { FunnelLostReason, FunnelMoveChoiceInput } from '../types/funnel.types';
import type { LostNoticeTextInput } from '../types/lostNotice.types';
import { FUNNEL_LOST_STAGE } from './funnelLabels';

/** El único motivo con el que el panel pregunta si se le avisa (WD: Buró, no). */
const FUNNEL_NOT_ELIGIBLE_REASON: FunnelLostReason = 'NO_CUMPLE_CONDICIONES';

/** Botón que mueve y le manda el aviso. */
export const LOST_NOTICE_NOTIFY_LABEL = 'Avisarle por WhatsApp';

/** Botón que solo mueve. */
export const LOST_NOTICE_SKIP_LABEL = 'Mover sin avisar';

/** Lo que dice el panel cuando el aviso salió, y cuando salió pero pasaron 24 h desde su último mensaje. */
const LOST_NOTICE_SENT_TEXT = 'Movido a Perdido · aviso enviado';
const LOST_NOTICE_SENT_LATE_TEXT =
  'Movido a Perdido · aviso enviado, pero pasaron 24 h desde su último mensaje: WhatsApp puede no entregarlo ' +
  '(revisa su estado en el chat)';

/** Lo que dice el panel si el aviso no salió porque Meta no respondió (timeout, red). */
const LOST_NOTICE_SEND_FAILED_TEXT = 'Movido a Perdido · el aviso no se pudo enviar; escríbele desde el chat';

/** El movimiento elegido es a Perdido por "No cumplió condiciones": el diálogo pregunta si se le avisa. */
export function asksLostNotice(input: FunnelMoveChoiceInput): boolean {
  const { choice } = input;
  return choice.to === FUNNEL_LOST_STAGE && choice.lostReason === FUNNEL_NOT_ELIGIBLE_REASON;
}

/**
 * El texto después de mover según el aviso: enviado (con o sin la advertencia de las 24 h), rechazado por Meta con su
 * code y título, o sin respuesta de Meta. `null` si no se pidió ("Mover sin avisar") o el movimiento no lo lleva.
 */
export function lostNoticeText(input: LostNoticeTextInput): string | null {
  const { notice } = input;
  if (!notice || notice.status === 'SKIPPED') return null;
  if (notice.status === 'SENT') return notice.reason === 'WINDOW_CLOSED' ? LOST_NOTICE_SENT_LATE_TEXT : LOST_NOTICE_SENT_TEXT;
  if (notice.reason === 'META_REJECTED') return `Movido a Perdido · el aviso no se envió · ${notice.metaCode}: ${notice.metaTitle}`;
  return LOST_NOTICE_SEND_FAILED_TEXT;
}
