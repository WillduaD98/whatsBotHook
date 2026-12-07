// Pantalla principal según la ruta (spec-06 E3): la de la tabla de rutas (lib/routes.ts) o, si la ruta no es de
// ninguna, la conversación abierta (ChatWindow), como antes.
import React from 'react';
import { findAdminScreen } from '../../lib/routes';
import type { AdminScreenProps } from '../../types/routes.types';
import { ChatWindow } from '../ChatWindow';

/** Muestra el panel de la ruta actual con la sesión, o el chat seleccionado. */
export const AdminScreen: React.FC<AdminScreenProps> = ({
  path,
  onNavigate,
  authToken,
  onUnauthorized,
  selectedConversation,
  onCloseConversation
}) => {
  const screen = findAdminScreen({ path });
  if (screen) return <screen.Component onNavigate={onNavigate} authToken={authToken} onUnauthorized={onUnauthorized} />;
  return (
    <ChatWindow conversation={selectedConversation} authToken={authToken} onUnauthorized={onUnauthorized} onBack={onCloseConversation} />
  );
};
