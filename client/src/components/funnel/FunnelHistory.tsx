// "Historial" de la ficha (spec-14 A5b): línea de tiempo con cada cambio de etapa (o motivo de Perdido), quién lo hizo
// y cuándo; lo más reciente primero, como lo manda el servidor.
import React from 'react';
import { History } from 'lucide-react';
import { FUNNEL_SECTION_TITLES } from '../../lib/funnelContact';
import { actorLabel, FUNNEL_COLUMN_LABELS } from '../../lib/funnelLabels';
import type { FunnelHistoryProps } from '../../types/funnel.types';
import { FunnelInfoSection } from './FunnelInfoSection';

/** Una línea vertical con un punto por cambio. */
export const FunnelHistory: React.FC<FunnelHistoryProps> = ({ history }) => (
  <FunnelInfoSection icon={History} title={FUNNEL_SECTION_TITLES.history}>
    {history.length === 0 && <p className="tw:m-0 tw:text-sm tw:text-muted">Sin cambios todavía</p>}
    <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-4 tw:border-l tw:border-line-strong tw:p-0 tw:pl-5">
      {history.map((change) => (
        <li key={`${change.at}-${change.to}`} className="tw:relative tw:flex tw:flex-col tw:gap-0.5 tw:text-sm">
          <span className="tw:absolute tw:-left-[1.6rem] tw:top-1.5 tw:size-2.5 tw:rounded-full tw:bg-accent" aria-hidden="true" />
          <span className="tw:text-ink">{FUNNEL_COLUMN_LABELS[change.lostReason ?? change.to]}</span>
          <span className="tw:text-xs tw:text-muted">
            {actorLabel({ actor: change.actor })} · {new Date(change.at).toLocaleString('es-MX')}
          </span>
        </li>
      ))}
    </ol>
  </FunnelInfoSection>
);
