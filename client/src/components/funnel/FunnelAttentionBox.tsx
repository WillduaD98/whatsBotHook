// Recuadro de atención personalizada en la ficha (spec-14 A5b): va primero si la persona está en atención. Su estado
// con color (azul "En espera", gris "Escribiendo…", rojo "Sin contestar"), cuánto lleva esperando y el motivo
// completo.
import React from 'react';
import { Hourglass } from 'lucide-react';
import { FUNNEL_ATTENTION_TONES } from '../../lib/funnelContact';
import { attentionReasonText, FUNNEL_ATTENTION_STATUS_LABELS, waitingLabel } from '../../lib/funnelLabels';
import type { FunnelAttentionBoxProps } from '../../types/funnelDetail.types';

/** Estado y espera arriba; el motivo abajo, en varias líneas si las trae. */
export const FunnelAttentionBox: React.FC<FunnelAttentionBoxProps> = ({ attention }) => (
  <section
    aria-label={FUNNEL_ATTENTION_STATUS_LABELS[attention.status]}
    className={`tw:flex tw:flex-col tw:gap-2 tw:rounded-xl tw:border tw:border-l-4 tw:bg-surface tw:p-4 ${FUNNEL_ATTENTION_TONES[attention.status]}`}
  >
    <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2 tw:text-sm">
      <span className="tw:font-semibold">{FUNNEL_ATTENTION_STATUS_LABELS[attention.status]}</span>
      <span className="tw:flex tw:items-center tw:gap-1 tw:text-muted">
        <Hourglass size={14} aria-hidden="true" />
        {waitingLabel({ waitingSince: attention.waitingSince, now: new Date() })}
      </span>
    </div>
    <p className="tw:m-0 tw:whitespace-pre-line tw:text-sm tw:text-ink">{attentionReasonText({ attention })}</p>
  </section>
);
