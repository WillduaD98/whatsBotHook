// Diálogo "Mover a…" (spec-14): el mismo para el botón y para el arrastre. Ofrece solo las etapas que el servidor
// permite y los motivos de Perdido; nada se mueve hasta confirmar (con "No cumplió condiciones", hasta elegir si se
// le avisa, spec-44; con Crédito colocado, hasta capturar el monto y la frecuencia, spec-46). Si el servidor lo
// rechaza, su texto sale aquí.
import React from 'react';
import { cardTitle, FUNNEL_COLUMN_LABELS, FUNNEL_META_NOTICE } from '../../lib/funnelLabels';
import type { FunnelMoveDialogProps } from '../../types/funnelBoardProps.types';
import { Dialog } from '../ui/Dialog';
import { FunnelMoveActions } from './FunnelMoveActions';
import { FunnelMoveOptions } from './FunnelMoveOptions';
import { FunnelPlacedFields } from './FunnelPlacedFields';
import { asksPlacedData } from '../../lib/funnelPlaced';

/** Etapa actual, opciones, aviso de Meta, error y los botones (con la pregunta del aviso, spec-44). */
export const FunnelMoveDialog: React.FC<FunnelMoveDialogProps> = ({ move }) => {
  const { pending, error, choose, setPlaced, close } = move;
  const card = pending?.card;

  return (
    <Dialog open={pending !== null} title={card ? `Mover a ${cardTitle({ card })}` : 'Mover a…'} onClose={close}>
      {card && pending && (
        <div className="tw:flex tw:flex-col tw:gap-4">
          {card.stage && (
            <p className="tw:m-0 tw:text-sm tw:text-muted">
              Hoy está en <strong className="tw:text-ink">{FUNNEL_COLUMN_LABELS[card.lostReason ?? card.stage]}</strong>. Elige la nueva etapa:
            </p>
          )}
          <FunnelMoveOptions card={card} choice={pending.choice} choose={choose} />
          {pending.choice && asksPlacedData({ choice: pending.choice }) && <FunnelPlacedFields placed={pending.placed} setPlaced={setPlaced} />}
          <p className="tw:m-0 tw:rounded-lg tw:bg-stale tw:px-3 tw:py-2.5 tw:text-xs tw:text-accent-light">{FUNNEL_META_NOTICE}</p>
          {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
          <FunnelMoveActions move={move} />
        </div>
      )}
    </Dialog>
  );
};
