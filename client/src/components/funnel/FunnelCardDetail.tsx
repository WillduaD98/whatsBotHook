// Detalle corto de la tarjeta: la línea de lo que contestó (monto · plazo · ciudad · a qué se dedica, spec-14 A6c),
// zona, en qué pregunta va, día de la visita y la campaña con que llegó. Solo lo que tenga; una persona que nunca fue
// prospecto no muestra nada de esto.
import React from 'react';
import { CalendarDays, MapPin, Megaphone, MessageCircleQuestion } from 'lucide-react';
import { prospectSummaryLine } from '../../lib/funnelContact';
import { coverageLine, stepLine, visitLine } from '../../lib/funnelLabels';
import type { FunnelCardInput } from '../../types/funnel.types';

/** La línea de lo que contestó arriba, luego una línea por dato con su ícono, y la campaña como etiqueta. */
export const FunnelCardDetail: React.FC<FunnelCardInput> = ({ card }) => {
  const { prospect } = card;
  const summary = prospectSummaryLine({ prospect });
  const lines = [
    { key: 'coverage', icon: MapPin, text: coverageLine({ prospect }) },
    { key: 'step', icon: MessageCircleQuestion, text: stepLine({ prospect }) },
    { key: 'visit', icon: CalendarDays, text: visitLine({ prospect }) }
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-1 tw:text-xs tw:text-muted">
      {summary && <span className="tw:font-display tw:text-[13px] tw:tabular-nums tw:text-ink">{summary}</span>}
      {lines.map(({ key, icon: Icon, text }) =>
        text ? (
          <span key={key} className="tw:flex tw:items-center tw:gap-1">
            <Icon size={12} aria-hidden="true" />
            {text}
          </span>
        ) : null
      )}
      {card.campaignKeyword && (
        <span className="tw:mt-1 tw:flex tw:w-fit tw:max-w-full tw:items-center tw:gap-1 tw:rounded-full tw:bg-column tw:px-2 tw:py-0.5 tw:text-accent-light">
          <Megaphone size={12} aria-hidden="true" />
          <span className="tw:truncate">{card.campaignKeyword}</span>
        </span>
      )}
    </div>
  );
};
