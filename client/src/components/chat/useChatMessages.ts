// Historial del chat abierto: lo pide al abrir el chat y cada 3 segundos para ver mensajes nuevos.
import { useCallback, useEffect, useState } from 'react';
import { fetchChatMessages, mergeMessages } from '../../lib/message';
import type { ChatMessagesState, OpenChatInput } from '../../types/chat.types';
import type { MessageDto } from '../../types/message.types';

/** Cada cuánto se vuelve a pedir el historial (ms). */
const MESSAGES_POLL_MS = 3000;

/**
 * Pide el historial al abrir el chat (mostrando "cargando") y luego cada 3 s. 401 → `onUnauthorized`; cualquier otro
 * error se ignora y el historial se queda como estaba. `addMessage` agrega un mensaje recién enviado sin repetirlo.
 */
export function useChatMessages(input: OpenChatInput): ChatMessagesState {
  const { authToken, onUnauthorized, conversation } = input;
  const waId = conversation.waId;
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = () =>
      fetchChatMessages({ authToken, waId }).then((outcome) => {
        if (outcome.status === 'unauthorized') {
          onUnauthorized();
          return;
        }
        setMessages(mergeMessages({ current: [], incoming: outcome.data }));
        setLoading(false);
      });
    setLoading(true);
    load().catch(() => setLoading(false));
    const interval = setInterval(() => load().catch(() => undefined), MESSAGES_POLL_MS);
    return () => clearInterval(interval);
  }, [authToken, conversation, waId, onUnauthorized]);

  const addMessage = useCallback((message: MessageDto) => {
    setMessages((current) => mergeMessages({ current, incoming: [message] }));
  }, []);

  return { messages, loading, addMessage };
}
