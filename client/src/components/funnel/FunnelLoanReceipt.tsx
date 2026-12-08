// El crédito en "Datos del prospecto" como lista tipo recibo (spec-14 A6a, opción 3 de la maqueta aprobada por WD):
// etiqueta a la izquierda en gris, valor a la derecha con números alineados y líneas finas entre filas. Sin caja, sin
// borde exterior y sin fondo; "Sin dato" en gris suave si no lo contestó.
import React from 'react';
import { FUNNEL_NO_DATA } from '../../lib/funnelContact';
import type { FunnelLoanReceiptProps } from '../../types/funnelDetail.types';

/** Una fila por dato: `<dt>` la etiqueta, `<dd>` el valor; la primera fila sin línea arriba. */
export const FunnelLoanReceipt: React.FC<FunnelLoanReceiptProps> = ({ rows }) => (
  <dl className="tw:m-0 tw:grid tw:grid-cols-[auto_1fr] tw:text-sm">
    {rows.map((row, index) => {
      const line = index === 0 ? '' : 'tw:border-t tw:border-line';
      return (
        <React.Fragment key={row.label}>
          <dt className={`tw:py-2.5 tw:text-muted ${line}`}>{row.label}</dt>
          <dd className={`tw:m-0 tw:py-2.5 tw:text-right ${line}`}>
            <span className={row.value === null ? 'tw:text-muted/60' : 'tw:text-base tw:font-semibold tw:tabular-nums tw:text-ink'}>
              {row.value ?? FUNNEL_NO_DATA}
            </span>
          </dd>
        </React.Fragment>
      );
    })}
  </dl>
);
