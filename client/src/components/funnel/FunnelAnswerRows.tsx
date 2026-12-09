// Lista de datos de "Datos del prospecto" (spec-14 A5b): etiqueta a la izquierda y respuesta a la derecha; lo que no
// contestó dice "Sin dato" en gris suave. Un dato con link ("Ver en mapa") abre en pestaña nueva y uno con aviso lo
// muestra debajo, en rojo (spec-28).
import React from 'react';
import { FUNNEL_NO_DATA } from '../../lib/funnelContact';
import type { FunnelAnswerRow, FunnelAnswerRowsProps } from '../../types/funnelDetail.types';

/** La respuesta: el texto (o "Sin dato"), como link si trae `href`, y el aviso si trae `note`. */
const FunnelAnswerValue: React.FC<FunnelAnswerRow> = ({ value, href, note }) => (
  <dd className={`tw:m-0 tw:flex tw:flex-col tw:items-end tw:text-right ${value === null ? 'tw:text-muted/60' : 'tw:text-ink'}`}>
    {href && value !== null ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className="tw:text-accent-light tw:underline">{value}</a>
    ) : (
      value ?? FUNNEL_NO_DATA
    )}
    {note && <span className="tw:text-xs tw:text-danger">{note}</span>}
  </dd>
);

/** Una fila por dato, separadas por una línea tenue. */
export const FunnelAnswerRows: React.FC<FunnelAnswerRowsProps> = ({ rows }) => (
  <dl className="tw:m-0 tw:flex tw:flex-col tw:divide-y tw:divide-line tw:rounded-xl tw:border tw:border-line tw:bg-surface">
    {rows.map((row) => (
      <div key={row.label} className="tw:flex tw:items-start tw:justify-between tw:gap-4 tw:px-4 tw:py-3 tw:text-sm">
        <dt className="tw:text-muted">{row.label}</dt>
        <FunnelAnswerValue {...row} />
      </div>
    ))}
  </dl>
);
