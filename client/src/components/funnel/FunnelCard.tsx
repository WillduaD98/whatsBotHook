// Tarjeta de una persona del embudo: nombre del CSV o número (abre su ficha), lo que dijo llamarse (spec-16), días en
// la etapa, su detalle y "Mover a…"; en la pestaña "Atención personalizada", además su solicitud y "Atendido". Se
// arrastra desde el asa; solo si tiene a dónde moverse. Atorada (más de 24 h en la etapa) → fondo azul tenue. Con
// mensajes sin responder (spec-14 A6b) → raya azul a la izquierda.
import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { Clock } from 'lucide-react';
import { daysInStageLabel, statedNameLine } from '../../lib/funnelLabels';
import type { FunnelCardProps } from '../../types/funnel.types';
import { FunnelAttentionInfo } from './FunnelAttentionInfo';
import { FunnelCardDetail } from './FunnelCardDetail';
import { FunnelCardHeader } from './FunnelCardHeader';
import { FunnelMoveButton } from './FunnelMoveButton';

/** La tarjeta; mientras se arrastra sigue al puntero y al soltarla regresa sola a su lugar. */
export const FunnelCard: React.FC<FunnelCardProps> = ({ card, onOpenDetail, onOpenMove, onOpenAttended }) => {
  const movable = card.leadId !== null && card.allowedMoves.length > 0;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: card.leadId ?? card.waId, disabled: !movable });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const tone = card.stale ? 'tw:border-stale-line tw:bg-stale' : 'tw:border-line tw:bg-surface';
  const waiting = card.attention?.pending ? 'tw:border-stale-line tw:border-l-3 tw:border-l-accent' : '';
  const statedName = statedNameLine({ card });

  return (
    <article ref={setNodeRef} style={style} className={`tw:flex tw:flex-col tw:gap-2 tw:rounded-xl tw:border tw:p-3 ${tone} ${waiting} ${isDragging ? 'tw:z-10 tw:shadow-2xl' : ''}`}>
      <FunnelCardHeader card={card} movable={movable} handleProps={{ attributes, listeners }} onOpenDetail={onOpenDetail} />
      {statedName && <p className="tw:m-0 tw:text-xs tw:text-muted">{statedName}</p>}
      {card.stageEnteredAt && (
        <span className="tw:flex tw:items-center tw:gap-1 tw:text-xs tw:text-muted">
          <Clock size={12} aria-hidden="true" />
          {daysInStageLabel({ stageEnteredAt: card.stageEnteredAt, now: new Date() })}
        </span>
      )}
      {card.attention && <FunnelAttentionInfo card={{ ...card, attention: card.attention }} onOpenAttended={onOpenAttended} />}
      <FunnelCardDetail card={card} />
      {movable && <FunnelMoveButton card={card} onOpenMove={onOpenMove} />}
    </article>
  );
};
