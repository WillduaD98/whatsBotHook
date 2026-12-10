// Lista "Después escribió" del recuadro de atención de la ficha (spec-14 A6c): los mensajes sin responder más nuevos
// (hasta `MAX_PENDING_MESSAGES_SHOWN`), del más viejo al más nuevo, cada uno con su hora. Lo que no es texto sale con
// su etiqueta ("📷 Foto"…). Texto del cliente: se pinta como texto de React (§24).
import React from 'react';
import { messageTime } from '../../lib/chatDates';
import { pendingMessageText } from '../../lib/funnelLabels';
import { MAX_PENDING_MESSAGES_SHOWN } from '../../lib/limits';
import type { FunnelPendingMessagesProps } from '../../types/funnelBoardProps.types';

/** Una fila por mensaje: la hora a la izquierda y el texto. */
export const FunnelPendingMessages: React.FC<FunnelPendingMessagesProps> = ({ messages }) => (
  <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-1.5 tw:p-0 tw:text-sm">
    {messages.slice(-MAX_PENDING_MESSAGES_SHOWN).map((message, index) => (
      <li key={`${message.at}-${index}`} className="tw:flex tw:gap-3">
        <time dateTime={message.at} className="tw:flex-none tw:tabular-nums tw:text-muted">
          {messageTime({ date: message.at })}
        </time>
        <span className="tw:min-w-0 tw:whitespace-pre-line tw:break-words tw:text-ink">{pendingMessageText({ message })}</span>
      </li>
    ))}
  </ol>
);
