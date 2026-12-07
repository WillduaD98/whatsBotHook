// Encabezado del chat: regresar, número del cliente, si está con el bot o con un asesor, y el botón de acciones.
import React from 'react';
import type { ChatHeaderProps } from '../../types/chat.types';

/** "←", avatar, número, "Modo asesor"/"Bot activo" y "⚙️". */
export const ChatHeader: React.FC<ChatHeaderProps> = ({ waId, stage, onBack, onToggleActions }) => (
  <div className="chat-header">
    <button className="chat-back-button" onClick={() => onBack?.()} aria-label="Regresar" title="Regresar">←</button>
    <div className="avatar">👤</div>
    <div className="chat-info">
      <h3>{waId}</h3>
      <div className="chat-subtitle">{stage === 'ASESOR' ? 'Modo asesor' : 'Bot activo'}</div>
    </div>
    <button className="advisor-toggle" onClick={onToggleActions} aria-label="Acciones" title="Acciones de asesor">⚙️</button>
  </div>
);
