// Encabezado de la lista de chats: título y botón para cerrar sesión.
import React from 'react';
import type { SidebarHeaderProps } from '../../types/conversation.types';

/** Estilo del botón "Cerrar sesión" (igual que antes). */
const LOGOUT_BUTTON_STYLE: React.CSSProperties = {
  marginLeft: 'auto',
  padding: '6px 10px',
  borderRadius: '8px',
  border: '1px solid #e6e8ee',
  background: 'white',
  cursor: 'pointer',
  fontSize: '12px',
  fontWeight: 700
};

/** "Chats" y el botón de cerrar sesión. */
export const SidebarHeader: React.FC<SidebarHeaderProps> = ({ onLogout }) => (
  <div className="sidebar-header" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
    <h2>Chats</h2>
    <button onClick={onLogout} style={LOGOUT_BUTTON_STYLE} aria-label="Cerrar sesión" title="Cerrar sesión">
      Cerrar sesión
    </button>
  </div>
);
