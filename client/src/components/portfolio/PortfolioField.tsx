// Campo de un diálogo de la Cartera (fecha o monto) y de "Capturar crédito nuevo" (spec-55 E3b-3; también el
// NumeroCredito como texto): etiqueta arriba y la caja de texto con los números alineados.
import React, { useId } from 'react';
import type { PortfolioFieldProps } from '../../types/portfolio.types';

/** La etiqueta ligada a su caja; un monto acepta centavos. */
export const PortfolioField: React.FC<PortfolioFieldProps> = ({ label, type, value, onChange }) => {
  const id = useId();
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
      <label htmlFor={id} className="tw:text-muted">{label}</label>
      <input
        id={id}
        type={type}
        inputMode={type === 'number' ? 'decimal' : undefined}
        step={type === 'number' ? '0.01' : undefined}
        min={type === 'number' ? '0' : undefined}
        value={value}
        onChange={(event) => onChange({ text: event.target.value })}
        className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-bg tw:px-3 tw:font-display tw:text-base tw:text-ink tw:tabular-nums"
      />
    </div>
  );
};
