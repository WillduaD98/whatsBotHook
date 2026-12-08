// La solicitud de atención en la tarjeta (spec-14 A4b): su estado, cuánto lleva esperando, sus mensajes sin responder
// (A6b), "Pidió:" y "Después escribió:" (A6c, completos al pasar el mouse) y el botón "Atendido".
import React from 'react';
import { Hourglass } from 'lucide-react';
import { FUNNEL_ATTENTION_STATUS_LABELS, waitingLabel } from '../../lib/funnelLabels';
import type { FunnelAttentionInfoProps } from '../../types/funnel.types';
import { FunnelAttendedButton } from './FunnelAttendedButton';
import { FunnelAttentionSummary } from './FunnelAttentionSummary';
import { FunnelPendingInfo } from './FunnelPendingInfo';

/** Etiqueta de estado y tiempo, pendientes, el resumen y botón; "Sin contestar" resalta en rojo. */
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
      <FunnelPendingInfo pending={attention.pending} size="card" />
      <FunnelAttentionSummary attention={attention} />
      <FunnelAttendedButton card={card} onOpenAttended={onOpenAttended} />
    </div>
  );
};
