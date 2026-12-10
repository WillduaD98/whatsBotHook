// Lista de la Cartera en el celular: una tarjeta por crédito con su fecha, atraso, monto, comprobante, botones y el
// estado de entrega de su último recordatorio (spec-40). En escritorio se esconde y se muestra la tabla
// (PortfolioTable).
import React from 'react';
import { shortWeekDay } from '../../lib/chatDates';
import { lateDaysLabel, proofLabel, reminderLabel } from '../../lib/portfolio';
import type { PortfolioListProps, PortfolioRowProps } from '../../types/portfolio.types';
import { PortfolioAmount } from './PortfolioAmount';
import { PortfolioClient } from './PortfolioClient';
import { PortfolioLastReminder } from './PortfolioLastReminder';
import { PortfolioRowActions } from './PortfolioRowActions';

/** Renglón "etiqueta · valor" de una tarjeta. */
const LINE_CLASS = 'tw:flex tw:items-start tw:justify-between tw:gap-3 tw:text-sm';

/** Una tarjeta. */
const PortfolioCard: React.FC<PortfolioRowProps> = ({ row, actions, proofs }) => {
  const template = reminderLabel({ row });
  return (
    <article className="tw:flex tw:flex-col tw:gap-2 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:p-4">
      <PortfolioClient row={row} />
      <div className={LINE_CLASS}><span className="tw:text-muted">Fecha de pago</span><b className="tw:font-display">{shortWeekDay({ day: row.dueDay })}</b></div>
      <div className={LINE_CLASS}><span className="tw:text-muted">Atraso</span><b className={row.tab === 'late' ? 'tw:text-danger' : ''}>{lateDaysLabel({ row })}</b></div>
      <div className={LINE_CLASS}><span className="tw:text-muted">Monto</span><PortfolioAmount row={row} /></div>
      <div className={LINE_CLASS}><span className="tw:text-muted">Comprobante</span><span className="tw:text-right">{proofLabel({ row })}</span></div>
      <PortfolioRowActions row={row} actions={actions} proofs={proofs} />
      {row.waId && row.tab !== 'settled' && <span className="tw:text-xs tw:text-muted">{template}</span>}
      <PortfolioLastReminder row={row} className="tw:block" />
    </article>
  );
};

/** Las tarjetas (solo en pantallas chicas). */
export const PortfolioCards: React.FC<PortfolioListProps> = ({ rows, actions, proofs }) => (
  <div className="tw:flex tw:flex-col tw:gap-2.5 tw:md:hidden">
    {rows.map((row) => (
      <PortfolioCard key={row.numeroCredito} row={row} actions={actions} proofs={proofs} />
    ))}
  </div>
);
