// Pantalla de chat del panel (spec-08 1c): sin conversación elegida, el aviso para elegir una; con conversación, el
// chat abierto (components/chat/OpenChat). Lo que ve el equipo es lo mismo de antes, sin el selector de suscripción
// ni el botón "📩 Consejo semanal".
import React from 'react';
import type { ChatWindowProps } from '../types/chat.types';
import { OpenChat } from './chat/OpenChat';

/** El chat abierto, o "Selecciona un chat para empezar". */
export const ChatWindow: React.FC<ChatWindowProps> = ({ conversation, authToken, onUnauthorized, onBack }) => {
  if (!conversation) {
    return (
      <div className="chat-window">
        <div className="chat-placeholder">
          <h2>Selecciona un chat para empezar</h2>
        </div>
      </div>
    );
  }
  return <OpenChat conversation={conversation} authToken={authToken} onUnauthorized={onUnauthorized} onBack={onBack} />;
};
