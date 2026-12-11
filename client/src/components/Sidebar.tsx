// Lista de chats del panel (spec-08 1d): se actualiza cada 5 s, se busca por número y cada fila abre su chat. Lo que
// ve el equipo es lo mismo de antes, sin la etiqueta "🔔 Suscrito".
import React, { useState } from 'react';
import { filterConversationsByNumber } from '../lib/conversation';
import type { SidebarProps } from '../types/conversation.types';
import { ConversationItem } from './sidebar/ConversationItem';
import { SidebarHeader } from './sidebar/SidebarHeader';
import { useConversations } from './sidebar/useConversations';

/** Lista de chats con su buscador por número. */
export const Sidebar: React.FC<SidebarProps> = ({ onSelectConversation, selectedConversationId, authToken, onUnauthorized, onLogout }) => {
  const { conversations, loading } = useConversations({ authToken, onUnauthorized });
  const [searchTerm, setSearchTerm] = useState('');

  if (loading) return <div className="sidebar">Loading...</div>;

  const filtered = filterConversationsByNumber({ conversations, searchTerm });
  return (
    <div className="sidebar">
      <SidebarHeader authToken={authToken} onUnauthorized={onUnauthorized} onLogout={onLogout} />
      <div className="sidebar-search">
        <input
          type="text"
          className="sidebar-search-input"
          placeholder="Buscar por número…"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>
      <div className="sidebar-content">
        {filtered.map((conversation) => (
          <ConversationItem
            key={conversation.id}
            conversation={conversation}
            selected={selectedConversationId === conversation.id}
            onSelect={onSelectConversation}
          />
        ))}
      </div>
    </div>
  );
};
