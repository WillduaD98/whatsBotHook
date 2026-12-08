// Botones de un renglón de la Cartera: "Actualizar monto" (solo atrasados; ámbar si hoy falta), "Pago físico" y
// "Recordatorio" (en las 3 pestañas, si tiene teléfono; al corriente va la plantilla de "antes del pago"). Cada uno abre su diálogo; nada se manda sin confirmar.
import React from 'react';
import { BUTTON_BASE_CLASS, BUTTON_FILLED_CLASS } from '../../lib/buttons';
import type { PortfolioRowProps } from '../../types/portfolio.types';

/** Borde y texto de un botón secundario. */
const SECONDARY_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:bg-transparent tw:px-3 tw:text-sm tw:whitespace-nowrap`;

/** Los botones que aplican a ese renglón, en una fila que se acomoda en el celular. */
export const PortfolioRowActions: React.FC<PortfolioRowProps> = ({ row, actions }) => (
  <div className="tw:flex tw:flex-wrap tw:gap-1.5 tw:md:justify-end">
    {row.tab === 'late' && (
      <button
        type="button"
        onClick={() => actions.open({ kind: 'amount', row })}
        className={`${SECONDARY_CLASS} ${row.needsAmountUpdate ? 'tw:border-warning/50 tw:text-warning' : 'tw:border-line-strong tw:text-ink'}`}
      >
        Actualizar monto
      </button>
    )}
    <button type="button" onClick={() => actions.open({ kind: 'physical', row })} className={`${SECONDARY_CLASS} tw:border-line-strong tw:text-ink`}>
      Pago físico
    </button>
    {row.waId && (
      <button
        type="button"
        onClick={() => actions.open({ kind: 'reminder', row })}
        className={`${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-3 tw:text-sm tw:font-semibold tw:text-bg tw:whitespace-nowrap`}
      >
        Recordatorio
      </button>
    )}
  </div>
);
