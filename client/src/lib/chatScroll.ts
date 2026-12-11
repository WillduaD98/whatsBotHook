// Scroll del historial del chat (spec-49, como WhatsApp): abre abajo, al traer mensajes anteriores la vista se queda en
// el mensaje que se estaba viendo y un mensaje nuevo baja la vista solo si el asesor ya estaba abajo.
import { CHAT_AT_BOTTOM_THRESHOLD_PX, CHAT_LOAD_OLDER_THRESHOLD_PX } from './limits';
import type { ChatScrollContainerInput, ChatScrollMarks, ChatScrollRestoreInput } from '../types/chat.types';

/** Marcas de un chat recién abierto: todavía sin mensajes y, al llegar los primeros, hasta abajo. */
export const INITIAL_CHAT_SCROLL_MARKS: ChatScrollMarks = {
  oldestId: null,
  newestId: null,
  initialDone: false,
  atBottom: true,
  anchorFromBottom: null
};

/** Cuántos px de historial quedan debajo de lo que se ve. */
export function distanceFromBottom(input: ChatScrollContainerInput): number {
  const { container } = input;
  return container.scrollHeight - container.scrollTop - container.clientHeight;
}

/** ¿El asesor está abajo (a `CHAT_AT_BOTTOM_THRESHOLD_PX` o menos del final)? */
export function isAtBottom(input: ChatScrollContainerInput): boolean {
  return distanceFromBottom(input) <= CHAT_AT_BOTTOM_THRESHOLD_PX;
}

/** ¿Llegó arriba (a `CHAT_LOAD_OLDER_THRESHOLD_PX` o menos del borde), donde se piden los anteriores? */
export function isNearTop(input: ChatScrollContainerInput): boolean {
  return input.container.scrollTop <= CHAT_LOAD_OLDER_THRESHOLD_PX;
}

/**
 * Acomoda el scroll después de que cambió el historial y devuelve las marcas nuevas. Primera vez con mensajes → hasta
 * abajo. Llegaron anteriores (cambió el más viejo) → la misma distancia al final que antes, así no brinca. Llegó uno
 * nuevo (cambió el más nuevo) → abajo solo si ya estaba abajo. Si no, no se mueve.
 */
export function restoreChatScroll(input: ChatScrollRestoreInput): ChatScrollMarks {
  const { container, marks, messages } = input;
  const oldestId = messages[0].id;
  const newestId = messages[messages.length - 1].id;
  const next: ChatScrollMarks = { ...marks, oldestId, newestId, initialDone: true };
  if (!marks.initialDone) {
    container.scrollTop = container.scrollHeight;
    return { ...next, atBottom: true };
  }
  if (oldestId !== marks.oldestId && marks.anchorFromBottom !== null) {
    container.scrollTop = container.scrollHeight - marks.anchorFromBottom;
    return { ...next, anchorFromBottom: null };
  }
  if (newestId !== marks.newestId && marks.atBottom) container.scrollTop = container.scrollHeight;
  return next;
}
