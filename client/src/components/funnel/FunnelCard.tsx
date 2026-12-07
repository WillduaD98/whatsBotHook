// Tarjeta de una persona del embudo: nombre o número (abre su ficha), días en la etapa, su detalle y "Mover a…". Se
// arrastra desde el asa; solo si tiene a dónde moverse. Atorada (más de 24 h en la etapa) → fondo azul tenue.
import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { ArrowRightLeft, Clock, GripVertical } from 'lucide-react';
import { cardTitle, daysInStageLabel } from '../../lib/funnelLabels';
import type { FunnelCardProps } from '../../types/funnel.types';
import { FunnelCardDetail } from './FunnelCardDetail';

/** La tarjeta; mientras se arrastra sigue al puntero y al soltarla regresa sola a su lugar. */
export const FunnelCard: React.FC<FunnelCardProps> = ({ card, onOpenDetail, onOpenMove }) => {
  const movable = card.leadId !== null && card.allowedMoves.length > 0;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: card.leadId ?? card.waId, disabled: !movable });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const tone = card.stale ? 'tw:border-stale-line tw:bg-stale' : 'tw:border-line tw:bg-surface';

  return (
    <article ref={setNodeRef} style={style} className={`tw:flex tw:flex-col tw:gap-2 tw:rounded-xl tw:border tw:p-3 ${tone} ${isDragging ? 'tw:z-10 tw:shadow-2xl' : ''}`}>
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
          <button type="button" aria-label={`Arrastrar a ${cardTitle({ card })}`} className="tw:cursor-grab tw:bg-transparent tw:p-0 tw:text-muted" {...listeners} {...attributes}>
            <GripVertical size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {card.stageEnteredAt && (
        <span className="tw:flex tw:items-center tw:gap-1 tw:text-xs tw:text-muted">
          <Clock size={12} aria-hidden="true" />
          {daysInStageLabel({ stageEnteredAt: card.stageEnteredAt, now: new Date() })}
        </span>
      )}
      <FunnelCardDetail card={card} />
      {movable && (
        <button
          type="button"
          onClick={() => onOpenMove({ card, to: null })}
          className="tw:flex tw:min-h-11 tw:items-center tw:justify-center tw:gap-2 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:text-sm tw:text-ink tw:hover:border-accent"
        >
          <ArrowRightLeft size={16} aria-hidden="true" />
          Mover a…
        </button>
      )}
    </article>
  );
};
