// Scroll del historial del chat abierto (spec-49, como WhatsApp): abre abajo, al llegar arriba pide los anteriores sin
// que la vista brinque y un mensaje nuevo baja la vista solo si el asesor ya estaba abajo. Reemplaza a useAutoScroll,
// que bajaba una sola vez cuando la lista todavía estaba vacía y por eso el chat abría arriba.
import { useCallback, useLayoutEffect, useRef } from 'react';
import { INITIAL_CHAT_SCROLL_MARKS, isAtBottom, isNearTop, restoreChatScroll } from '../../lib/chatScroll';
import type { ChatScrollInput, ChatScrollMarks, ChatScrollState } from '../../types/chat.types';

/**
 * El contenedor con scroll y su `onScroll`. Las marcas (primer y último mensaje, si está abajo, la distancia al final
 * antes de pedir anteriores) se guardan en un ref y vuelven a empezar con cada chat. El acomodo va en
 * `useLayoutEffect`: antes de pintar, así no se ve el brinco.
 */
export function useChatScroll(input: ChatScrollInput): ChatScrollState {
  const { waId, messages, hasMore, loadingOlder, loadOlder } = input;
  const containerRef = useRef<HTMLDivElement>(null);
  const marksRef = useRef<ChatScrollMarks>(INITIAL_CHAT_SCROLL_MARKS);

  useLayoutEffect(() => {
    marksRef.current = INITIAL_CHAT_SCROLL_MARKS;
  }, [waId]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || messages.length === 0) return;
    marksRef.current = restoreChatScroll({ container, marks: marksRef.current, messages });
  }, [messages]);

  const onScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    marksRef.current = { ...marksRef.current, atBottom: isAtBottom({ container }) };
    if (!isNearTop({ container }) || !hasMore || loadingOlder) return;
    marksRef.current = { ...marksRef.current, anchorFromBottom: container.scrollHeight - container.scrollTop };
    loadOlder();
  }, [hasMore, loadingOlder, loadOlder]);

  return { containerRef, onScroll };
}
