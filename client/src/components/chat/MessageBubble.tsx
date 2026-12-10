// Un mensaje del historial: su adjunto, el texto renglón por renglón, por qué no se entregó si Meta lo marcó "failed"
// ("⚠ No entregado · code: título", spec-44) y la hora con las palomitas de entrega.
import React from 'react';
import { messageTime } from '../../lib/chatDates';
import { notDeliveredText } from '../../lib/message';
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
  const outgoing = message.direction === 'outgoing';
  return (
    <div className={`message ${outgoing ? 'outgoing' : 'incoming'}`}>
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
        {outgoing && message.status === 'failed' && (
          <span className="message-delivery-error">{notDeliveredText({ error: message.deliveryError })}</span>
        )}
        <span className="message-time">
          {messageTime({ date: message.createdAt })}
          {outgoing && <DeliveryTicks status={message.status} />}
        </span>
      </div>
    </div>
  );
};
