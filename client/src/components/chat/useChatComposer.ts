// Caja de texto del chat: lo que escribe el asesor y su envío (solo en modo asesor; eso lo decide la caja).
import { useState } from 'react';
import { runChatAction } from '../../lib/chatAction';
import { sendChatText } from '../../lib/message';
import type { ChatComposerState, ChatSenderInput } from '../../types/chat.types';

/** Manda el texto (si no está vacío ni se está mandando otro), lo agrega al historial y limpia la caja. */
export function useChatComposer(input: ChatSenderInput): ChatComposerState {
  const { conversation, authToken, onUnauthorized, onSent } = input;
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!inputText.trim() || sending) return;
    setSending(true);
    const result = await runChatAction({
      request: () => sendChatText({ authToken, waId: conversation.waId, text: inputText }),
      onUnauthorized,
      serverErrorMessage: 'Error al enviar mensaje',
      connectionErrorMessage: 'Error de conexión al enviar mensaje'
    });
    if (result) {
      onSent(result.data);
      setInputText('');
    }
    setSending(false);
  };

  return { inputText, setInputText, sending, send };
}
