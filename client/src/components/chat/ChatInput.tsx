// Caja para escribirle al cliente: solo se puede usar en modo ASESOR. Enter manda (Shift+Enter no).
import React from 'react';
import type { ChatInputProps } from '../../types/chat.types';

/** Campo de texto y botón ➤ ("…" mientras manda). */
export const ChatInput: React.FC<ChatInputProps> = ({ stage, composer }) => {
  const isAdvisor = stage === 'ASESOR';
  return (
    <div className="chat-input-area">
      <input
        type="text"
        className="chat-input"
        placeholder={isAdvisor ? 'Escribe un mensaje...' : 'Cambia a modo ASESOR para responder'}
        value={composer.inputText}
        onChange={(e) => composer.setInputText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            composer.send();
          }
        }}
        disabled={!isAdvisor}
      />
      <button
        className="chat-send-button"
        onClick={composer.send}
        disabled={!isAdvisor || !composer.inputText.trim() || composer.sending}
        aria-label="Enviar"
      >
        {composer.sending ? '…' : '➤'}
      </button>
    </div>
  );
};
