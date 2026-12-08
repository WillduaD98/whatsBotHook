// Un chat de la lista: el nombre de la persona (con su número en chico si tiene nombre, spec-16), hora del último
// mensaje, su resumen y las etiquetas.
import React from 'react';
import { sidebarTime } from '../../lib/chatDates';
import { contactName, contactPhoneHint } from '../../lib/contactName';
import { conversationPreview } from '../../lib/conversation';
import type { ConversationItemProps } from '../../types/conversation.types';
import { ConversationBadges } from './ConversationBadges';

/** Fila del chat; tocarla lo abre. */
export const ConversationItem: React.FC<ConversationItemProps> = ({ conversation, selected, onSelect }) => (
  <div className={`conversation-item ${selected ? 'active' : ''}`} onClick={() => onSelect(conversation)}>
    <div className="avatar">👤</div>
    <div className="conversation-info">
      <div className="conversation-row">
        <div className="conversation-name">{contactName(conversation)}</div>
        <div className="conversation-time">{sidebarTime({ date: conversation.lastMessageAt || conversation.updatedAt })}</div>
      </div>
      {contactPhoneHint(conversation) ? (
        <div className="tw:mb-1 tw:text-xs tw:text-(--text-secondary)">{contactPhoneHint(conversation)}</div>
      ) : null}
      <div className="conversation-preview">{conversationPreview({ conversation })}</div>
      <ConversationBadges conversation={conversation} />
    </div>
  </div>
);
