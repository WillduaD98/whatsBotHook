// Historial del chat: un separador de fecha cada vez que cambia el día y los mensajes del más viejo al más nuevo. Es el
// contenedor con scroll (spec-49): al subir se piden los anteriores y arriba se ve "Cargando anteriores…".
import React from 'react';
import { dayLabel, isSameDay } from '../../lib/chatDates';
import type { MessageListProps } from '../../types/chat.types';
import { MessageBubble } from './MessageBubble';

/** "Loading messages..." mientras carga; si no, los mensajes con sus separadores. */
export const MessageList: React.FC<MessageListProps> = ({ messages, loading, loadingOlder, containerRef, onScroll, authToken, onUnauthorized }) => (
  <div className="chat-messages" ref={containerRef} onScroll={onScroll}>
    {loadingOlder && <div className="date-separator"><span>Cargando anteriores…</span></div>}
    {loading ? (
      <div>Loading messages...</div>
    ) : (
      messages.map((message, index) => {
        const previous = index > 0 ? messages[index - 1] : null;
        const showDate = !previous || !isSameDay({ first: previous.createdAt, second: message.createdAt });
        return (
          <React.Fragment key={message.id}>
            {showDate && <div className="date-separator"><span>{dayLabel({ date: message.createdAt })}</span></div>}
            <MessageBubble message={message} authToken={authToken} onUnauthorized={onUnauthorized} />
          </React.Fragment>
        );
      })
    )}
  </div>
);
