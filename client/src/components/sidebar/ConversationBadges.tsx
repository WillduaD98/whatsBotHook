// Etiquetas de un chat en la lista: etapa y cliente verificado. La de suscripción se quitó (spec-08); la del
// onboarding viejo, con su borrado (spec-12).
import React from 'react';
import type { ConversationBadgesProps } from '../../types/conversation.types';

/** Etapa del chat (resaltada si está con un asesor) y las etiquetas que apliquen. */
export const ConversationBadges: React.FC<ConversationBadgesProps> = ({ conversation }) => (
  <div className="conversation-badges">
    <span className={`status-badge ${conversation.stage === 'ASESOR' ? 'status-asesor' : ''}`}>{conversation.stage}</span>
    {/* En conversaciones viejas el campo no viene: solo se muestra si es true. */}
    {conversation.clienteVerificado === true && <span className="mini-badge mini-badge--cliente">👤 Cliente</span>}
  </div>
);
