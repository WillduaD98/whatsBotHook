// Sección "Para confirmar" de la vista previa del CSV de créditos (spec-60): cada fila cuyo NumeroCredito ya existe sin
// NumeroCliente, con lo guardado, lo del CSV, la pista del WhatsApp y su casilla (sin marcar por defecto). Los textos
// salen de lib/sameClientConfirmation; React escapa el nombre (sin HTML crudo).
import React from 'react';
import {
  sameClientCheckboxLabel,
  sameClientCsvLine,
  sameClientHeading,
  sameClientStoredLine,
  sameClientTitle,
  sameClientWhatsappHint
} from '../../lib/sameClientConfirmation';
import type { SameClientRowProps, SameClientSectionProps } from '../../types/credit.types';

/** Una fila "Para confirmar": sus tres líneas, la pista y la casilla. */
const SameClientRow: React.FC<SameClientRowProps> = ({ candidate, checked, toggleRow }) => (
  <li style={{ marginTop: '8px' }}>
    <div>{sameClientHeading({ candidate })}</div>
    <div>{sameClientStoredLine({ candidate })}</div>
    <div>{sameClientCsvLine({ candidate })}</div>
    <div>{sameClientWhatsappHint({ candidate })}</div>
    <label>
      <input type="checkbox" checked={checked} onChange={() => toggleRow({ fila: candidate.fila })} />{' '}
      {sameClientCheckboxLabel({ candidate })}
    </label>
  </li>
);

/** La sección completa; nada si no hay filas por confirmar. */
export const SameClientSection: React.FC<SameClientSectionProps> = ({ candidates, selection }) =>
  candidates.length > 0 ? (
    <div style={{ marginTop: '8px' }}>
      <div>{sameClientTitle({ count: candidates.length })}</div>
      <ul>
        {candidates.map((candidate) => (
          <SameClientRow
            key={candidate.fila}
            candidate={candidate}
            checked={selection.selectedRows.has(candidate.fila)}
            toggleRow={selection.toggleRow}
          />
        ))}
      </ul>
    </div>
  ) : null;
