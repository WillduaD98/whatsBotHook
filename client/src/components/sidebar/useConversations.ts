// Lista de chats del panel: la pide al montar y cada 5 segundos para ver cambios de etapa y mensajes nuevos.
import { useEffect, useState } from 'react';
import { fetchConversations } from '../../lib/conversation';
import type { ApiAccessInput } from '../../types/api.types';
import type { ConversationListDto, ConversationsState } from '../../types/conversation.types';

/** Cada cuánto se vuelve a pedir la lista (ms). */
const CONVERSATIONS_POLL_MS = 5000;

/**
 * Pide la lista ahora y cada 5 s. 401 → `onUnauthorized` (la lista queda cargando, como antes); cualquier otro error
 * se ignora en silencio y la lista se queda como estaba.
 */
export function useConversations(input: ApiAccessInput): ConversationsState {
  const { authToken, onUnauthorized } = input;
  const [conversations, setConversations] = useState<ConversationListDto>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => {
      fetchConversations({ authToken })
        .then((outcome) => {
          if (outcome.status === 'unauthorized') {
            onUnauthorized();
            return;
          }
          setConversations(outcome.data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    };
    load();
    const interval = setInterval(load, CONVERSATIONS_POLL_MS);
    return () => clearInterval(interval);
  }, [authToken, onUnauthorized]);

  return { conversations, loading };
}
