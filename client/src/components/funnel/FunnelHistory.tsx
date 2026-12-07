// Historial de etapas de la ficha: cada cambio con su etapa (o motivo de Perdido), quién lo hizo y cuándo; lo más
// reciente primero, como lo manda el servidor.
import React from 'react';
import { actorLabel, FUNNEL_COLUMN_LABELS } from '../../lib/funnelLabels';
import type { FunnelHistoryProps } from '../../types/funnel.types';

/** Lista con un punto por cambio. */
export const FunnelHistory: React.FC<FunnelHistoryProps> = ({ history }) => (
  <section>
    <h3 className="tw:m-0 tw:mb-3 tw:text-sm tw:font-semibold">Historial de etapas</h3>
    {history.length === 0 && <p className="tw:m-0 tw:text-sm tw:text-muted">Sin cambios todavía</p>}
    <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-3 tw:p-0">
      {history.map((change) => (
        <li key={`${change.at}-${change.to}`} className="tw:flex tw:gap-3 tw:text-sm">
          <span className="tw:mt-1.5 tw:size-2.5 tw:shrink-0 tw:rounded-full tw:bg-accent" aria-hidden="true" />
          <span>
            {FUNNEL_COLUMN_LABELS[change.lostReason ?? change.to]}
            <span className="tw:text-muted">
              {' · '}
              {actorLabel({ actor: change.actor })} · {new Date(change.at).toLocaleString('es-MX')}
            </span>
          </span>
        </li>
      ))}
    </ol>
  </section>
);
