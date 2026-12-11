// Pantalla "Embudo" (spec-14): las personas del embudo de crédito por pestaña (Prospectos, Clientes, Perdidos y
// Atención personalizada), en columnas por etapa o motivo. Al abrir una tarjeta, "Detalles del contacto" (ficha y
// chat, spec-14 A5b) toma el lugar del tablero. Desde aquí se mueve de etapa (botón o arrastre), se marca
// "Atendido", se confirma o se reagenda la cita (spec-31, spec-45) y se bloquea o desbloquea al contacto (spec-35).
// Bajo el encabezado, el aviso de la limpieza de prospectos (spec-34) y el de morosos detectados por el sistema
// (spec-35); junto a las pestañas, el contador "N por confirmar" que filtra el tablero (spec-36). Arriba de todo, el
// texto del aviso por WhatsApp del último movimiento por "No cumplió condiciones" (spec-44), del último "Reagendar"
// (spec-45) o de la última "Cita confirmada" (spec-48). Solo arma las piezas; el estado vive en useFunnelScreen y
// useContactBlock. Diseño nuevo (Tailwind, `tw:`).
import React from 'react';
import '../../styles/funnel.css';
import type { FunnelPanelProps } from '../../types/funnelBoardProps.types';
import { AutoBlockNotice } from './AutoBlockNotice';
import { ContactBlockDialog } from './ContactBlockDialog';
import { FunnelAttendedDialog } from './FunnelAttendedDialog';
import { FunnelBoard } from './FunnelBoard';
import { FunnelConfirmVisitDialog } from './FunnelConfirmVisitDialog';
import { FunnelContactView } from './FunnelContactView';
import { FunnelHeader } from './FunnelHeader';
import { FunnelMoveDialog } from './FunnelMoveDialog';
import { FunnelPendingConfirmFilter } from './FunnelPendingConfirmFilter';
import { FunnelPurgeNotice } from './FunnelPurgeNotice';
import { FunnelRescheduleDialog } from './FunnelRescheduleDialog';
import { FunnelTabs } from './FunnelTabs';
import { PanelNoticeBanner } from './PanelNoticeBanner';
import { useAutoBlockNotice } from './useAutoBlockNotice';
import { useContactBlock } from './useContactBlock';
import { useFunnelPurgePreview } from './useFunnelPurgePreview';
import { useFunnelScreen } from './useFunnelScreen';

/** El tablero (encabezado con buscador, avisos, pestañas y columnas) o "Detalles del contacto", y los diálogos. */
export const FunnelPanel: React.FC<FunnelPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const screen = useFunnelScreen({ authToken, onUnauthorized });
  const purgePreview = useFunnelPurgePreview({ authToken, onUnauthorized });
  const autoBlockNotice = useAutoBlockNotice({ authToken, onUnauthorized });
  const { board, move } = screen;
  const contactBlock = useContactBlock({ authToken, onUnauthorized, onDone: screen.applyLeadChange });

  return (
    <div className="stats-panel dark-screen tw:gap-6 tw:bg-bg tw:p-4 tw:font-sans tw:text-ink tw:md:p-8">
      <PanelNoticeBanner notice={move} />
      <PanelNoticeBanner notice={screen.reschedule} />
      <PanelNoticeBanner notice={screen.confirmVisit} />
      {screen.contactOpen ? (
        <FunnelContactView screen={screen} contactBlock={contactBlock} authToken={authToken} onUnauthorized={onUnauthorized} />
      ) : (
        <>
          <FunnelHeader query={screen.query} onChange={screen.setQuery} onBack={() => onNavigate('/')} />
          <FunnelPurgeNotice preview={purgePreview} />
          <AutoBlockNotice notice={autoBlockNotice} onOpenDetail={screen.openDetail} />
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <FunnelTabs tab={screen.tab} counts={board.board?.tabCounts ?? null} onSelect={screen.selectTab} />
            <FunnelPendingConfirmFilter
              count={board.board?.pendingConfirmationCount ?? null}
              active={screen.pendingOnly}
              onToggle={screen.togglePendingOnly}
            />
          </div>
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
      <FunnelRescheduleDialog reschedule={screen.reschedule} />
      <ContactBlockDialog contactBlock={contactBlock} />
    </div>
  );
};
