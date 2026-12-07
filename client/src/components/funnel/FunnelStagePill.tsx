// Etapa de la ficha: la etapa (o el motivo, si está en Perdido) con cuánto lleva en ella, y su número.
import React from 'react';
import { daysInStageLabel, FUNNEL_COLUMN_LABELS } from '../../lib/funnelLabels';
import type { FunnelCardInput } from '../../types/funnel.types';

/** Píldora con la etapa y los días; al lado, el número de WhatsApp. */
export const FunnelStagePill: React.FC<FunnelCardInput> = ({ card }) => (
  <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
    {card.stage && (
      <span className="tw:rounded-full tw:bg-accent-light tw:px-3 tw:py-1 tw:text-sm tw:font-semibold tw:text-bg">
        {FUNNEL_COLUMN_LABELS[card.lostReason ?? card.stage]}
        {card.stageEnteredAt && ` · ${daysInStageLabel({ stageEnteredAt: card.stageEnteredAt, now: new Date() })}`}
      </span>
    )}
    <span className="tw:text-sm tw:text-muted">+{card.waId}</span>
  </div>
);
