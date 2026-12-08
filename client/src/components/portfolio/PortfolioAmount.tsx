// Monto de un renglón de la Cartera: lo que toca, el original tachado si se actualizó, lo pendiente si ya se aplicó
// algo y el aviso ámbar "Actualizar monto" mientras hoy no se actualice.
import React from 'react';
import { pendingLabel } from '../../lib/portfolio';
import { formatPesos } from '../../lib/pilotoPanel';
import type { PortfolioCellProps } from '../../types/portfolio.types';

/** El monto y sus notas, uno debajo de otro. */
export const PortfolioAmount: React.FC<PortfolioCellProps> = ({ row }) => {
  const pending = pendingLabel({ row });
  return (
    <div className="tw:flex tw:flex-col tw:items-end tw:gap-0.5">
      <span className="tw:font-display tw:tabular-nums">{formatPesos({ monto: row.amountDue })}</span>
      {row.currentAmount !== null && (
        <span className="tw:text-xs tw:text-muted tw:line-through">{formatPesos({ monto: row.originalAmount })}</span>
      )}
      {pending && <span className="tw:text-xs tw:text-warning">{pending}</span>}
      {row.needsAmountUpdate && (
        <span className="tw:mt-1 tw:whitespace-nowrap tw:rounded-full tw:bg-warning/10 tw:px-2 tw:py-0.5 tw:text-xs tw:font-medium tw:text-warning">
          ● Actualizar monto
        </span>
      )}
    </div>
  );
};
