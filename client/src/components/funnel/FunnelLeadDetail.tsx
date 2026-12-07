// Ficha de una persona del embudo: su etapa y cuánto lleva en ella, lo que contestó como prospecto, su campaña y el
// historial de etapas. Desde aquí también se abre "Mover a…".
import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelLeadBodyProps, FunnelLeadDetailProps } from '../../types/funnel.types';
import { Dialog } from '../ui/Dialog';
import { FunnelCardDetail } from './FunnelCardDetail';
import { FunnelHistory } from './FunnelHistory';
import { FunnelStagePill } from './FunnelStagePill';

/** Lo ya cargado de la ficha: etapa, detalle, historial y "Mover a…" si tiene a dónde moverse. */
const FunnelLeadBody: React.FC<FunnelLeadBodyProps> = ({ detail, onOpenMove }) => {
  const { card } = detail;
  return (
    <div className="tw:flex tw:flex-col tw:gap-5">
      <FunnelStagePill card={card} />
      <FunnelCardDetail card={card} />
      <FunnelHistory history={detail.history} />
      {card.allowedMoves.length > 0 && (
        <button
          type="button"
          onClick={() => onOpenMove({ card, to: null })}
          className="tw:flex tw:min-h-11 tw:items-center tw:justify-center tw:gap-2 tw:rounded-lg tw:bg-accent tw:font-semibold tw:text-bg"
        >
          <ArrowRightLeft size={16} aria-hidden="true" />
          Mover a…
        </button>
      )}
    </div>
  );
};

/** La ficha en un diálogo; mientras carga, "Cargando…", y si falla, el error. */
export const FunnelLeadDetail: React.FC<FunnelLeadDetailProps> = ({ open, detail, error, onClose, onOpenMove }) => (
  <Dialog open={open} title={detail ? cardTitle({ card: detail.card }) : 'Ficha'} onClose={onClose}>
    {error && <p className="tw:m-0 tw:text-danger">{error}</p>}
    {!detail && !error && <p className="tw:m-0 tw:text-muted">Cargando…</p>}
    {detail && <FunnelLeadBody detail={detail} onOpenMove={onOpenMove} />}
  </Dialog>
);
