// Pantalla "Embudo" (spec-14): las personas del embudo de crédito por pestaña (Prospectos, Clientes, Perdidos y
// Atención personalizada), en columnas por etapa o motivo. Al abrir una tarjeta, "Detalles del contacto" (ficha y
// chat, spec-14 A5b) toma el lugar del tablero. Desde aquí se mueve de etapa (botón o arrastre), se marca
// "Atendido" y se confirma la cita (spec-31). Bajo el encabezado, el aviso de la limpieza de prospectos (spec-34). Solo arma las piezas; el estado vive en useFunnelScreen. Diseño nuevo (Tailwind, `tw:`).
import React from 'react';
import '../../styles/funnel.css';
import type { FunnelPanelProps } from '../../types/funnel.types';
import { FunnelAttendedDialog } from './FunnelAttendedDialog';
import { FunnelBoard } from './FunnelBoard';
import { FunnelConfirmVisitDialog } from './FunnelConfirmVisitDialog';
import { FunnelContactView } from './FunnelContactView';
import { FunnelHeader } from './FunnelHeader';
import { FunnelMoveDialog } from './FunnelMoveDialog';
import { FunnelPurgeNotice } from './FunnelPurgeNotice';
import { FunnelTabs } from './FunnelTabs';
import { useFunnelPurgePreview } from './useFunnelPurgePreview';
import { useFunnelScreen } from './useFunnelScreen';

/** El tablero (encabezado con buscador, pestañas y columnas) o "Detalles del contacto", y los diálogos. */
export const FunnelPanel: React.FC<FunnelPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const screen = useFunnelScreen({ authToken, onUnauthorized });
  const purgePreview = useFunnelPurgePreview({ authToken, onUnauthorized });
  const { board, move } = screen;

  return (
    <div className="stats-panel dark-screen tw:gap-6 tw:bg-bg tw:p-4 tw:font-sans tw:text-ink tw:md:p-8">
      {screen.contactOpen ? (
        <FunnelContactView screen={screen} authToken={authToken} onUnauthorized={onUnauthorized} />
      ) : (
        <>
          <FunnelHeader query={screen.query} onChange={screen.setQuery} onBack={() => onNavigate('/')} />
          <FunnelPurgeNotice preview={purgePreview} />
          <FunnelTabs tab={screen.tab} counts={board.board?.tabCounts ?? null} onSelect={screen.selectTab} />
          {board.error && <p className="tw:m-0 tw:text-danger">{board.error}</p>}
          {board.loading && !board.board && <p className="tw:m-0 tw:text-muted">Cargando…</p>}
          <FunnelBoard
            columns={screen.columns}
            onOpenDetail={screen.openDetail}
            onOpenMove={move.open}
            onOpenAttended={screen.attended.open}
            onDropConfirmVisit={screen.confirmVisit.openFromDrop}
          />
        </>
      )}
      <FunnelMoveDialog move={move} />
      <FunnelAttendedDialog attended={screen.attended} />
      <FunnelConfirmVisitDialog confirmVisit={screen.confirmVisit} authToken={authToken} onUnauthorized={onUnauthorized} />
    </div>
  );
};
