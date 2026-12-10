// Opciones del diálogo "Mover a…": las etapas a las que el servidor deja mover a la persona (`allowedMoves`) y, si
// puede ir a Perdido, una opción por cada motivo ("Perdido: Desistió"…). Una sola se elige.
import React from 'react';
import { FUNNEL_COLUMN_LABELS, FUNNEL_LOST_REASON_OPTIONS, FUNNEL_LOST_STAGE as LOST_STAGE } from '../../lib/funnelLabels';
import type { FunnelMoveChoice } from '../../types/funnel.types';
import type { FunnelMoveOptionsProps } from '../../types/funnelBoardProps.types';
import { FunnelMoveOption } from './FunnelMoveOption';

/** Grupo de opciones como radios. */
export const FunnelMoveOptions: React.FC<FunnelMoveOptionsProps> = ({ card, choice, choose }) => {
  const stageOptions: FunnelMoveChoice[] = card.allowedMoves.filter((to) => to !== LOST_STAGE).map((to) => ({ to, lostReason: null }));
  const lostOptions: FunnelMoveChoice[] = card.allowedMoves.includes(LOST_STAGE)
    ? FUNNEL_LOST_REASON_OPTIONS.map((lostReason) => ({ to: LOST_STAGE, lostReason }))
    : [];

  return (
    <fieldset className="tw:m-0 tw:flex tw:flex-col tw:gap-2 tw:border-0 tw:p-0">
      <legend className="tw:sr-only">Nueva etapa</legend>
      {[...stageOptions, ...lostOptions].map((option) => (
        <FunnelMoveOption
          key={`${option.to}-${option.lostReason ?? ''}`}
          option={option}
          label={option.lostReason ? `Perdido: ${FUNNEL_COLUMN_LABELS[option.lostReason]}` : FUNNEL_COLUMN_LABELS[option.to]}
          checked={choice?.to === option.to && choice.lostReason === option.lostReason}
          choose={choose}
        />
      ))}
    </fieldset>
  );
};
