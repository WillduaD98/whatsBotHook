// Aviso automático por WhatsApp de un cambio hecho en el panel (textos de WD): cuándo pregunta "Mover a…" si se le
// avisa ("No cumplió condiciones", spec-44), los textos de esos dos botones y el texto que se muestra después según lo
// que regresó el servidor, igual para "Mover a…", "Reagendar" (spec-45) y "Cita confirmada" (spec-48); solo cambia qué
// se hizo, al inicio.
import type { FunnelLostReason, FunnelMoveChoiceInput } from '../types/funnel.types';
import type { PanelNoticeTextInput } from '../types/panelNotice.types';
import type { CalendarDayInput } from '../types/portfolio.types';
import { longSpanishDay } from './chatDates';
import { FUNNEL_LOST_STAGE } from './funnelLabels';

/** El único motivo con el que el panel pregunta si se le avisa (WD: Buró, no). */
const FUNNEL_NOT_ELIGIBLE_REASON: FunnelLostReason = 'NO_CUMPLE_CONDICIONES';

/** Botón que mueve y le manda el aviso. */
export const NOT_ELIGIBLE_NOTIFY_LABEL = 'Avisarle por WhatsApp';

/** Botón que solo mueve. */
export const NOT_ELIGIBLE_SKIP_LABEL = 'Mover sin avisar';

/** Qué se hizo, al inicio del texto del aviso de "No cumplió condiciones". */
export const LOST_MOVE_ACTION_TEXT = 'Movido a Perdido';

/** Lo que se agrega cuando el aviso salió, y cuando salió pero pasaron 24 h desde su último mensaje. */
const NOTICE_SENT_TEXT = 'aviso enviado';
const NOTICE_SENT_LATE_TEXT =
  'aviso enviado, pero pasaron 24 h desde su último mensaje: WhatsApp puede no entregarlo (revisa su estado en el chat)';

/** Lo que se agrega si el aviso no salió porque Meta no respondió (timeout, red). */
const NOTICE_SEND_FAILED_TEXT = 'el aviso no se pudo enviar; escríbele desde el chat';

/** Qué se hizo en "Cita confirmada", al inicio del texto del aviso (spec-48). */
export const VISIT_CONFIRMED_ACTION_TEXT = 'Cita confirmada';

/** Qué se hizo en "Reagendar", al inicio del texto del aviso: "Cita cambiada al jueves 10 de diciembre". */
export function rescheduledActionText(input: CalendarDayInput): string {
  return `Cita cambiada al ${longSpanishDay(input)}`;
}

/** El movimiento elegido es a Perdido por "No cumplió condiciones": el diálogo pregunta si se le avisa. */
export function asksNotEligibleNotice(input: FunnelMoveChoiceInput): boolean {
  const { choice } = input;
  return choice.to === FUNNEL_LOST_STAGE && choice.lostReason === FUNNEL_NOT_ELIGIBLE_REASON;
}

/** Lo que dice el aviso después de qué se hizo: enviado (con o sin las 24 h), rechazado por Meta o sin respuesta. */
function noticeOutcomeText(input: PanelNoticeTextInput): string | null {
  const { notice } = input;
  if (!notice || notice.status === 'SKIPPED') return null;
  if (notice.status === 'SENT') return notice.reason === 'WINDOW_CLOSED' ? NOTICE_SENT_LATE_TEXT : NOTICE_SENT_TEXT;
  if (notice.reason === 'META_REJECTED') return `el aviso no se envió · ${notice.metaCode}: ${notice.metaTitle}`;
  return NOTICE_SEND_FAILED_TEXT;
}

/**
 * El texto después del cambio, "{qué se hizo} · {cómo le fue al aviso}". `null` si no se pidió ("Mover sin avisar")
 * o el cambio no lo lleva.
 */
export function panelNoticeText(input: PanelNoticeTextInput): string | null {
  const outcome = noticeOutcomeText(input);
  return outcome === null ? null : `${input.action} · ${outcome}`;
}
