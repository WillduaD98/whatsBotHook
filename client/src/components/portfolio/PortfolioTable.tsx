// Lista de la Cartera en escritorio: una tabla con cliente, fecha de pago, atraso, monto, comprobante y acciones (con
// el estado de entrega del último recordatorio, spec-40). En el celular se esconde y se muestran tarjetas
// (PortfolioCards).
import React from 'react';
import { shortWeekDay } from '../../lib/chatDates';
import { lateDaysLabel, proofLabel, reminderLabel } from '../../lib/portfolio';
import type { PortfolioListProps, PortfolioRowProps } from '../../types/portfolio.types';
import { PortfolioAmount } from './PortfolioAmount';
import { PortfolioClient } from './PortfolioClient';
import { PortfolioLastReminder } from './PortfolioLastReminder';
import { PortfolioRowActions } from './PortfolioRowActions';

/** Borde y espacio de cada celda. */
const CELL_CLASS = 'tw:border-t tw:border-line tw:px-4 tw:py-3 tw:align-top';

/** Una fila: los datos del crédito y sus botones, con la plantilla que se mandaría abajo. */
const PortfolioTableRow: React.FC<PortfolioRowProps> = ({ row, actions, proofs }) => {
  const template = reminderLabel({ row });
  return (
    <tr>
      <td className={CELL_CLASS}><PortfolioClient row={row} /></td>
      <td className={`${CELL_CLASS} tw:font-display tw:whitespace-nowrap`}>{shortWeekDay({ day: row.dueDay })}</td>
      <td className={`${CELL_CLASS} tw:font-display tw:font-semibold ${row.tab === 'late' ? 'tw:text-danger' : 'tw:text-muted'}`}>{lateDaysLabel({ row })}</td>
      <td className={`${CELL_CLASS} tw:text-right`}><PortfolioAmount row={row} /></td>
      <td className={`${CELL_CLASS} tw:text-sm ${row.proofCount + row.physicalTotal > 0 ? 'tw:text-success' : 'tw:text-muted'}`}>{proofLabel({ row })}</td>
      <td className={CELL_CLASS}>
        <PortfolioRowActions row={row} actions={actions} proofs={proofs} />
        {row.waId && row.tab !== 'settled' && <span className="tw:mt-1 tw:block tw:text-right tw:text-xs tw:text-muted">{template}</span>}
        <PortfolioLastReminder row={row} className="tw:mt-1 tw:block tw:text-right" />
      </td>
    </tr>
  );
};

/** La tabla (PortfolioPanel la muestra solo en pantallas medianas o más grandes). */
export const PortfolioTable: React.FC<PortfolioListProps> = ({ rows, actions, proofs }) => (
  <table className="tw:w-full tw:border-collapse tw:text-sm">
    <thead>
      <tr className="tw:text-left tw:text-xs tw:text-muted">
        {['Cliente', 'Fecha de pago', 'Atraso', 'Monto', 'Comprobante', 'Acciones'].map((title) => (
          <th key={title} className={`tw:px-4 tw:py-2 tw:font-medium ${title === 'Monto' || title === 'Acciones' ? 'tw:text-right' : ''}`}>
            {title}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <PortfolioTableRow key={row.numeroCredito} row={row} actions={actions} proofs={proofs} />
      ))}
    </tbody>
  </table>
);
