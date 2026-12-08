// Lista de datos de "Datos del prospecto" (spec-14 A5b): etiqueta a la izquierda y respuesta a la derecha; lo que no
// contestó dice "Sin dato" en gris suave.
import React from 'react';
import { FUNNEL_NO_DATA } from '../../lib/funnelContact';
import type { FunnelAnswerRowsProps } from '../../types/funnelDetail.types';

/** Una fila por dato, separadas por una línea tenue. */
export const FunnelAnswerRows: React.FC<FunnelAnswerRowsProps> = ({ rows }) => (
  <dl className="tw:m-0 tw:flex tw:flex-col tw:divide-y tw:divide-line tw:rounded-xl tw:border tw:border-line tw:bg-surface">
    {rows.map(({ label, value }) => (
      <div key={label} className="tw:flex tw:items-start tw:justify-between tw:gap-4 tw:px-4 tw:py-3 tw:text-sm">
        <dt className="tw:text-muted">{label}</dt>
        <dd className={`tw:m-0 tw:text-right ${value === null ? 'tw:text-muted/60' : 'tw:text-ink'}`}>{value ?? FUNNEL_NO_DATA}</dd>
      </div>
    ))}
  </dl>
);
