// Pantalla "Embudo" (spec-14): las personas del embudo de crédito por pestaña (Prospectos, Clientes, Perdidos y
// Atención personalizada), en columnas por etapa o motivo. Desde aquí se abre la ficha, se mueve de etapa (botón o
// arrastre) y se marca "Atendido". Solo arma las piezas; el estado vive en useFunnelScreen. Es la primera pantalla con
// el diseño nuevo (Tailwind, `tw:`).
import React from 'react';
import '../../styles/funnel.css';
import type { FunnelPanelProps } from '../../types/funnel.types';
import { FunnelAttendedDialog } from './FunnelAttendedDialog';
import { FunnelBoard } from './FunnelBoard';
import { FunnelHeader } from './FunnelHeader';
import { FunnelLeadDetail } from './FunnelLeadDetail';
import { FunnelMoveDialog } from './FunnelMoveDialog';
import { FunnelTabs } from './FunnelTabs';
import { useFunnelScreen } from './useFunnelScreen';

/** Encabezado con buscador, pestañas, tablero, ficha y diálogos de "Mover a…" y "Atendido". */
export const FunnelPanel: React.FC<FunnelPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const screen = useFunnelScreen({ authToken, onUnauthorized });
  const { board, move } = screen;

  return (
    <div className="stats-panel tw:gap-6 tw:bg-bg tw:p-4 tw:font-sans tw:text-ink tw:md:p-8">
      <FunnelHeader query={screen.query} onChange={screen.setQuery} onBack={() => onNavigate('/')} />
      <FunnelTabs tab={screen.tab} counts={board.board?.tabCounts ?? null} onSelect={screen.selectTab} />
      {board.error && <p className="tw:m-0 tw:text-danger">{board.error}</p>}
      {board.loading && !board.board && <p className="tw:m-0 tw:text-muted">Cargando…</p>}
      <FunnelBoard columns={screen.columns} onOpenDetail={screen.openDetail} onOpenMove={move.open} onOpenAttended={screen.attended.open} />
      <FunnelLeadDetail
        open={screen.leadOpen}
        detail={screen.lead.detail}
        error={screen.lead.error}
        onClose={screen.closeDetail}
        onOpenMove={move.open}
      />
      <FunnelMoveDialog move={move} />
      <FunnelAttendedDialog attended={screen.attended} />
    </div>
  );
};
