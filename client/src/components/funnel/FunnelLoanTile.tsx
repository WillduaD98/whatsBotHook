// Cuadro del crédito en "Datos del prospecto" (spec-14 A5b): "Monto", "Plazo" o "Pago semanal" con el número grande;
// "Sin dato" en gris suave si no lo contestó.
import React from 'react';
import { FUNNEL_NO_DATA } from '../../lib/funnelContact';
import type { FunnelLoanTileProps } from '../../types/funnelDetail.types';

/** Etiqueta pequeña arriba y el valor grande abajo. */
export const FunnelLoanTile: React.FC<FunnelLoanTileProps> = ({ label, value }) => (
  <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-1 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:p-3">
    <span className="tw:text-xs tw:text-muted">{label}</span>
    <span className={`tw:truncate tw:font-display tw:font-semibold ${value === null ? 'tw:text-sm tw:text-muted/60' : 'tw:text-lg tw:text-ink'}`}>
      {value ?? FUNNEL_NO_DATA}
    </span>
  </div>
);
