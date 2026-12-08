// La solicitud de atención en la tarjeta (spec-14 A4b): su estado, cuánto lleva esperando, el motivo cortado a 2
// líneas (completo al pasar el mouse y en el diálogo) y el botón "Atendido".
import React from 'react';
import { Hourglass } from 'lucide-react';
import { FUNNEL_ATTENTION_STATUS_LABELS, waitingLabel } from '../../lib/funnelLabels';
import type { FunnelAttentionInfoProps } from '../../types/funnel.types';
import { FunnelAttendedButton } from './FunnelAttendedButton';

/** Etiqueta de estado y tiempo, motivo y botón; "Sin contestar" resalta en rojo. */
export const FunnelAttentionInfo: React.FC<FunnelAttentionInfoProps> = ({ card, onOpenAttended }) => {
  const { attention } = card;
  const tone = attention.status === 'UNANSWERED' ? 'tw:text-danger' : 'tw:text-accent-light';

  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-xs">
        <span className={`tw:rounded-full tw:bg-column tw:px-2 tw:py-0.5 tw:font-medium ${tone}`}>
          {FUNNEL_ATTENTION_STATUS_LABELS[attention.status]}
        </span>
        <span className="tw:flex tw:items-center tw:gap-1 tw:text-muted">
          <Hourglass size={12} aria-hidden="true" />
          {waitingLabel({ waitingSince: attention.waitingSince, now: new Date() })}
        </span>
      </div>
      {attention.reason && (
        <p title={attention.reason} className="tw:m-0 tw:line-clamp-2 tw:text-xs tw:text-ink">
          {attention.reason}
        </p>
      )}
      <FunnelAttendedButton card={card} onOpenAttended={onOpenAttended} />
    </div>
  );
};
