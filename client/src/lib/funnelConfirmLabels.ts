// Textos de "Por confirmar" en el embudo (spec-36, aprobados por WD): la marca de la tarjeta, con cuánto queda de las
// 24 horas para escribirle o el aviso de que ya no se puede, y el contador "N por confirmar" de la pestaña. Las
// cuentas de las 24 horas viven en lib/prospect.ts (las mismas de "Confirmar cita").
import type {
  FunnelPendingConfirmCountInput,
  FunnelPendingConfirmMarkText,
  FunnelPendingConfirmTextInput
} from '../types/funnel.types';
import { formatRemaining, remainingWindowMs } from './prospect';

/** Inicio de la marca de la tarjeta. */
const PENDING_CONFIRM_PREFIX = '📋 Por confirmar';

/** Lo que sigue a la marca cuando ya pasaron las 24 horas (o no se sabe su último mensaje). */
const PENDING_CONFIRM_CLOSED_TEXT = 'Ya no se le puede escribir';

/**
 * La marca de la tarjeta: "📋 Por confirmar · Quedan 5 h 12 min para escribirle", o "📋 Por confirmar · Ya no se le
 * puede escribir" si ya pasaron las 24 horas. `windowOpen` dice cuál de los dos tonos lleva.
 */
export function pendingConfirmText(input: FunnelPendingConfirmTextInput): FunnelPendingConfirmMarkText {
  const remainingMs = remainingWindowMs({ lastUserInteractionAt: input.pendingConfirmation.lastUserInteractionAt, now: input.now });
  const windowOpen = remainingMs > 0;
  const detail = windowOpen ? formatRemaining({ remainingMs }) : PENDING_CONFIRM_CLOSED_TEXT;
  return { text: `${PENDING_CONFIRM_PREFIX} · ${detail}`, windowOpen };
}

/** El contador junto a las pestañas: "N por confirmar". */
export function pendingConfirmCountText(input: FunnelPendingConfirmCountInput): string {
  return `${input.count} por confirmar`;
}
