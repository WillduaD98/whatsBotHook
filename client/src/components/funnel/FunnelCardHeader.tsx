// Encabezado de la tarjeta del embudo: el nombre o número (abre su ficha si está en el embudo) y el asa para arrastrar,
// solo si tiene a dónde moverse.
import React from 'react';
import { GripVertical } from 'lucide-react';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelCardHeaderProps } from '../../types/funnel.types';

/** Título como botón y, si se puede mover, el asa con los eventos de `useDraggable`. */
export const FunnelCardHeader: React.FC<FunnelCardHeaderProps> = ({ card, movable, handleProps, onOpenDetail }) => (
  <div className="tw:flex tw:items-start tw:gap-2">
    <button
      type="button"
      onClick={() => onOpenDetail({ card })}
      disabled={!card.leadId}
      className="tw:min-w-0 tw:flex-1 tw:bg-transparent tw:p-0 tw:text-left tw:text-sm tw:font-semibold tw:text-ink tw:hover:text-accent-light"
    >
      {cardTitle({ card })}
    </button>
    {movable && (
      <button
        type="button"
        aria-label={`Arrastrar a ${cardTitle({ card })}`}
        className="tw:cursor-grab tw:bg-transparent tw:p-0 tw:text-muted"
        {...handleProps.listeners}
        {...handleProps.attributes}
      >
        <GripVertical size={16} aria-hidden="true" />
      </button>
    )}
  </div>
);
