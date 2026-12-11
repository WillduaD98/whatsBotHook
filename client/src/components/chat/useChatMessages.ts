// Historial del chat abierto por páginas (spec-49, como WhatsApp): al abrir pide los últimos mensajes, cada 3 segundos
// vuelve a pedir esa última página para ver los nuevos y, al subir, pide los anteriores (useOlderChatPages).
import { useCallback, useEffect, useState } from 'react';
import { fetchChatPage, mergeMessages } from '../../lib/message';
import type { ChatMessagesState, OpenChatInput } from '../../types/chat.types';
import type { MessageDto } from '../../types/message.types';
import { useOlderChatPages } from './useOlderChatPages';

/** Cada cuánto se vuelve a pedir la página más reciente (ms). */
const MESSAGES_POLL_MS = 3000;

/**
 * Pide la última página al abrir el chat (mostrando "cargando") y luego cada 3 s; lo que llega se junta con lo que ya
 * hay (sin repetidos), así las páginas anteriores no se pierden. Si quedan anteriores lo dice la primera respuesta. 401
 * → `onUnauthorized`; otro error se ignora. La respuesta de un chat que ya se cerró se descarta.
 */
export function useChatMessages(input: OpenChatInput): ChatMessagesState {
  const { authToken, onUnauthorized, conversation } = input;
  const waId = conversation.waId;
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const older = useOlderChatPages({ ...input, messages, hasMore, setMessages, setHasMore });

  useEffect(() => {
    let active = true;
    let firstAnswered = false;
    const load = () =>
      fetchChatPage({ authToken, waId, before: null }).then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setMessages((current) => mergeMessages({ current, incoming: outcome.data.messages }));
        if (!firstAnswered) setHasMore(outcome.data.hasMore);
        firstAnswered = true;
        setLoading(false);
      });
    setMessages([]);
    setHasMore(false);
    setLoading(true);
    load().catch(() => setLoading(false));
    const interval = setInterval(() => load().catch(() => undefined), MESSAGES_POLL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [authToken, conversation, waId, onUnauthorized]);

  /** Agrega un mensaje recién enviado sin repetirlo. */
  const addMessage = useCallback((message: MessageDto) => {
    setMessages((current) => mergeMessages({ current, incoming: [message] }));
  }, []);

  return { messages, loading, addMessage, hasMore, ...older };
}
