// Encabezado de la lista de chats: título, "Cerrar todas las sesiones" (spec-49) y el botón para cerrar sesión.
import React from 'react';
import { LOGOUT_ALL_TEXTS } from '../../lib/auth';
import type { SidebarHeaderProps } from '../../types/conversation.types';
import { LogoutAllDialog } from './LogoutAllDialog';
import { useLogoutAll } from './useLogoutAll';

/** Estilo de los botones de sesión (igual que el de "Cerrar sesión" de antes). */
const SESSION_BUTTON_STYLE: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: '8px',
  border: '1px solid #e6e8ee',
  background: 'white',
  cursor: 'pointer',
  fontSize: '12px',
  fontWeight: 700
};

/** "Chats", "Cerrar todas las sesiones" (con su confirmación) y "Cerrar sesión". */
export const SidebarHeader: React.FC<SidebarHeaderProps> = ({ authToken, onUnauthorized, onLogout }) => {
  const logoutAll = useLogoutAll({ authToken, onUnauthorized, onLogout });
  return (
    <div className="sidebar-header" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <h2>Chats</h2>
      <button onClick={logoutAll.openDialog} style={{ ...SESSION_BUTTON_STYLE, marginLeft: 'auto' }} title={LOGOUT_ALL_TEXTS.button}>
        {LOGOUT_ALL_TEXTS.button}
      </button>
      <button onClick={onLogout} style={SESSION_BUTTON_STYLE} aria-label="Cerrar sesión" title="Cerrar sesión">
        Cerrar sesión
      </button>
      <LogoutAllDialog state={logoutAll} />
    </div>
  );
};
