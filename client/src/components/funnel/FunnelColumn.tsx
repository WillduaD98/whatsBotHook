// Una columna del embudo: su nombre, cuántas personas tiene (el total del servidor, aunque el buscador oculte
// algunas), quién la mueve (Bot o Tú) y sus tarjetas. Es zona donde se puede soltar una tarjeta.
import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { FUNNEL_COLUMN_LABELS, FUNNEL_MOVER_LABELS } from '../../lib/funnelLabels';
import type { FunnelColumnProps } from '../../types/funnel.types';
import { FunnelCard } from './FunnelCard';

/** Encabezado y tarjetas; se aclara mientras una tarjeta pasa por encima. */
export const FunnelColumn: React.FC<FunnelColumnProps> = ({ column, onOpenDetail, onOpenMove, onOpenAttended }) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.key });

  return (
    <section
      ref={setNodeRef}
      aria-label={FUNNEL_COLUMN_LABELS[column.key]}
      className={`tw:flex tw:flex-col tw:gap-3 tw:rounded-2xl tw:border tw:p-3 ${isOver ? 'tw:border-accent tw:bg-surface' : 'tw:border-line tw:bg-column'}`}
    >
      <header className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:px-1">
        <div className="tw:flex tw:items-center tw:gap-2">
          <span className="tw:size-2 tw:rounded-full tw:bg-accent" aria-hidden="true" />
          <h2 className="tw:m-0 tw:font-display tw:text-sm tw:font-semibold">{FUNNEL_COLUMN_LABELS[column.key]}</h2>
          <span className="tw:text-xs tw:text-muted">{column.count}</span>
        </div>
        {column.movedBy && <span className="tw:text-xs tw:text-muted">{FUNNEL_MOVER_LABELS[column.movedBy]}</span>}
      </header>
      {column.items.length === 0 && <p className="tw:m-0 tw:px-1 tw:text-xs tw:text-muted">Sin personas</p>}
      {column.items.map((card) => (
        <FunnelCard
          key={card.leadId ?? card.waId}
          card={card}
          onOpenDetail={onOpenDetail}
          onOpenMove={onOpenMove}
          onOpenAttended={onOpenAttended}
        />
      ))}
    </section>
  );
};
