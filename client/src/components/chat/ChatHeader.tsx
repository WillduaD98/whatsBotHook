// Encabezado del chat: regresar, el nombre de la persona (spec-16), su número y su crédito si lo tiene, si está con el
// bot o con un asesor, y el botón de acciones.
import React from 'react';
import { contactName } from '../../lib/contactName';
import { chatHeaderSubtitle } from '../../lib/conversation';
import type { ChatHeaderProps } from '../../types/chat.types';

/** "←", avatar, nombre, "+52… · crédito NNNNNN · Modo asesor"/"Bot activo" y "⚙️". */
export const ChatHeader: React.FC<ChatHeaderProps> = ({ conversation, stage, onBack, onToggleActions }) => (
  <div className="chat-header">
    <button className="chat-back-button" onClick={() => onBack?.()} aria-label="Regresar" title="Regresar">←</button>
    <div className="avatar">👤</div>
    <div className="chat-info">
      <h3>{contactName(conversation)}</h3>
      <div className="chat-subtitle">{chatHeaderSubtitle({ conversation, stage })}</div>
    </div>
    <button className="advisor-toggle" onClick={onToggleActions} aria-label="Acciones" title="Acciones de asesor">⚙️</button>
  </div>
);
