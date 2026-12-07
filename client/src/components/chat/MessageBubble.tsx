// Un mensaje del historial: su adjunto, el texto renglón por renglón y la hora con las palomitas de entrega.
import React from 'react';
import { messageTime } from '../../lib/chatDates';
import { splitLines } from '../../lib/text';
import type { DeliveryTicksProps, MessageBubbleProps } from '../../types/chat.types';
import { MessageAttachment } from './MessageAttachment';

/** Palomitas de un mensaje saliente: ⚠ falló, ✓✓ entregado o leído (azul si leído), ✓ enviado. */
const DeliveryTicks: React.FC<DeliveryTicksProps> = ({ status }) => (
  <span className={`msg-ticks ${status === 'read' ? 'msg-ticks--read' : ''}`}>
    {status === 'failed' ? ' ⚠' : status === 'read' || status === 'delivered' ? ' ✓✓' : ' ✓'}
  </span>
);

/** Burbuja del mensaje, a la derecha si lo mandamos nosotros. */
export const MessageBubble: React.FC<MessageBubbleProps> = (props) => {
  const { message } = props;
  const lines = splitLines({ text: message.text });
  return (
    <div className={`message ${message.direction === 'outgoing' ? 'outgoing' : 'incoming'}`}>
      <div className="message-content">
        <MessageAttachment {...props} />
        {message.text && (
          <div className="message-text">
            {lines.map((line, i) => (
              <React.Fragment key={i}>
                {line}
                {i < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </div>
        )}
        <span className="message-time">
          {messageTime({ date: message.createdAt })}
          {message.direction === 'outgoing' && <DeliveryTicks status={message.status} />}
        </span>
      </div>
    </div>
  );
};
