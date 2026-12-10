// Encabezado de la tarjeta del embudo: el nombre o número (abre "Detalles del contacto" si está en el embudo o ya
// escribió, spec-14 A5b), debajo el sello si está bloqueado o tiene la marca de atención (spec-35) y la marca "Por
// confirmar" (spec-36), y el asa para arrastrar, solo si tiene a dónde moverse.
import React from 'react';
import { GripVertical } from 'lucide-react';
import { BUTTON_BORDERLESS_CLASS } from '../../lib/buttons';
import { contactTargetOf } from '../../lib/funnel';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelCardHeaderProps } from '../../types/funnelBoardProps.types';
import { ContactBlockSeal } from './ContactBlockSeal';
import { FunnelPendingConfirmMark } from './FunnelPendingConfirmMark';

/** Título como botón y, si se puede mover, el asa con los eventos de `useDraggable`. */
export const FunnelCardHeader: React.FC<FunnelCardHeaderProps> = ({ card, movable, handleProps, onOpenDetail }) => (
  <div className="tw:flex tw:items-start tw:gap-2">
    <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1">
      <button
        type="button"
        onClick={() => onOpenDetail({ card })}
        disabled={contactTargetOf({ card }) === null}
        className={`${BUTTON_BORDERLESS_CLASS} tw:bg-transparent tw:p-0 tw:text-left tw:text-sm tw:font-semibold tw:text-ink tw:hover:text-accent-light tw:focus-visible:outline-2 tw:focus-visible:outline-accent`}
      >
        {cardTitle({ card })}
      </button>
      <ContactBlockSeal card={card} />
      {card.pendingConfirmation && <FunnelPendingConfirmMark pendingConfirmation={card.pendingConfirmation} />}
    </div>
    {movable && (
      <button
        type="button"
        aria-label={`Arrastrar a ${cardTitle({ card })}`}
        className={`${BUTTON_BORDERLESS_CLASS} tw:cursor-grab tw:bg-transparent tw:p-0 tw:text-muted`}
        {...handleProps.listeners}
        {...handleProps.attributes}
      >
        <GripVertical size={16} aria-hidden="true" />
      </button>
    )}
  </div>
);
