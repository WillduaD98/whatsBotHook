// Mensajes anteriores del chat abierto (spec-49): al llegar arriba se piden los anteriores al más viejo que ya se ve y
// se juntan al principio del historial.
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchChatPage, mergeMessages } from '../../lib/message';
import type { OlderChatPagesInput, OlderChatPagesState } from '../../types/chat.types';

/**
 * `loadOlder` pide la página anterior al mensaje más viejo (una a la vez, y solo si el servidor dijo que hay más). 401
 * → `onUnauthorized`; otro error deja todo como estaba. Si mientras tanto se abrió otro chat, la respuesta se descarta.
 */
export function useOlderChatPages(input: OlderChatPagesInput): OlderChatPagesState {
  const { authToken, onUnauthorized, conversation, messages, hasMore, setMessages, setHasMore } = input;
  const waId = conversation.waId;
  const [loadingOlder, setLoadingOlder] = useState(false);
  const openWaIdRef = useRef(waId);
  const oldestId = messages.length > 0 ? messages[0].id : null;

  useEffect(() => {
    openWaIdRef.current = waId;
    setLoadingOlder(false);
  }, [waId]);

  const loadOlder = useCallback(() => {
    if (!hasMore || loadingOlder || oldestId === null) return;
    setLoadingOlder(true);
    const isStillOpen = () => openWaIdRef.current === waId;
    fetchChatPage({ authToken, waId, before: oldestId })
      .then((outcome) => {
        if (!isStillOpen()) return;
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setMessages((current) => mergeMessages({ current, incoming: outcome.data.messages }));
        setHasMore(outcome.data.hasMore);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isStillOpen()) setLoadingOlder(false);
      });
  }, [authToken, waId, oldestId, hasMore, loadingOlder, onUnauthorized, setMessages, setHasMore]);

  return { loadingOlder, loadOlder };
}
