// Columna "Chat" de "Detalles del contacto" (spec-14 A5b): el mismo chat del panel (ChatWindow, tal cual, §6) con la
// conversación de la persona. Su flecha (solo en el celular) regresa a la pestaña "Ficha". Si todavía no ha escrito,
// el aviso; mientras carga la ficha, nada. El marco (spec-14 A5d) toma todo el alto de la columna con una sola fila
// que puede encogerse, para que el historial haga scroll dentro y la caja para escribir quede abajo, y le regresa al
// chat el color de texto de la pantalla de Chats (`--text-primary`), que el tema oscuro del Embudo cambiaba.
import React from 'react';
import { FUNNEL_NO_CHAT } from '../../lib/funnelContact';
import type { FunnelChatColumnProps } from '../../types/funnelDetail.types';
import { ChatWindow } from '../ChatWindow';

/** El chat dentro de un marco con su propio scroll, o el aviso. */
export const FunnelChatColumn: React.FC<FunnelChatColumnProps> = ({ detail, authToken, onUnauthorized, onShowFicha }) => {
  if (!detail) return null;
  if (!detail.conversation) {
    return <p className="tw:m-0 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:p-6 tw:text-center tw:text-sm tw:text-muted">{FUNNEL_NO_CHAT}</p>;
  }
  return (
    <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-rows-[minmax(0,1fr)] tw:overflow-hidden tw:rounded-xl tw:border tw:border-line tw:text-(--text-primary)">
      <ChatWindow conversation={detail.conversation} authToken={authToken} onUnauthorized={onUnauthorized} onBack={onShowFicha} />
    </div>
  );
};
