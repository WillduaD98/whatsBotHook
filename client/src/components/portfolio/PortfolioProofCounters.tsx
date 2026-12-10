// Contadores de comprobantes por revisar de la Cartera (spec-37), que no dependen de la búsqueda: "N comprobantes por
// revisar" (de los clientes de las 3 pestañas; al tocarlo deja solo a los que tienen alguno, y otra vez lo quita) y
// "Sin crédito ligado (N)" (abre la ventana con los que no le cuentan a ningún renglón).
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import type { PortfolioProofCountersProps } from '../../types/portfolio.types';

/** Borde y texto de un contador. */
const COUNTER_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-xl tw:border tw:px-4 tw:text-sm tw:whitespace-nowrap`;

/** Activo (filtro puesto) o con pendientes en ámbar; sin pendientes, neutro. */
const ACTIVE_CLASS = 'tw:border-warning tw:bg-warning/15 tw:text-warning';
const PENDING_CLASS = 'tw:border-warning/50 tw:bg-transparent tw:text-warning';
const IDLE_CLASS = 'tw:border-line tw:bg-transparent tw:text-muted';

/** Los dos botones; no aparecen hasta que llega la primera respuesta. */
export const PortfolioProofCounters: React.FC<PortfolioProofCountersProps> = ({ list, proofs }) => {
  if (!list.data) return null;
  const { pendingProofsTotal, unlinkedPendingProofs } = list.data;
  const filterClass = list.withProofs ? ACTIVE_CLASS : pendingProofsTotal > 0 ? PENDING_CLASS : IDLE_CLASS;
  return (
    <div className="tw:flex tw:flex-wrap tw:gap-2">
      <button type="button" aria-pressed={list.withProofs} onClick={list.toggleWithProofs} className={`${COUNTER_CLASS} ${filterClass}`}>
        {pendingProofsTotal} {pendingProofsTotal === 1 ? 'comprobante' : 'comprobantes'} por revisar
      </button>
      <button
        type="button"
        onClick={() => proofs.open({ scope: { kind: 'unlinked' }, title: 'Comprobantes sin crédito ligado' })}
        className={`${COUNTER_CLASS} ${unlinkedPendingProofs > 0 ? PENDING_CLASS : IDLE_CLASS}`}
      >
        Sin crédito ligado ({unlinkedPendingProofs})
      </button>
    </div>
  );
};
