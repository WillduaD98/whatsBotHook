// Diálogo "Actualizar monto · {nombre}" (spec-18): el monto actual, el nuevo (con las comisiones de hoy) y el último
// cambio (quién, cuándo, de cuánto a cuánto). "Guardar" lo manda al servidor y quita el aviso por hoy.
import React, { useState } from 'react';
import { shortDateTime } from '../../lib/chatDates';
import { formatPesos } from '../../lib/pilotoPanel';
import { dialogContext, lateDaysLabel, portfolioRowName, readAmountText } from '../../lib/portfolio';
import type { PortfolioDialogBodyProps, PortfolioDialogProps } from '../../types/portfolio.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';
import { PortfolioField } from './PortfolioField';

/** Los campos y botones; se arma de nuevo al abrir otro renglón (empieza en blanco). */
const AmountUpdateForm: React.FC<PortfolioDialogBodyProps> = ({ row, actions }) => {
  const [amountText, setAmountText] = useState('');
  const amount = readAmountText({ text: amountText });
  const last = row.lastAmountChange;
  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <p className="tw:m-0 tw:text-sm tw:text-muted">{dialogContext({ row })} · {lateDaysLabel({ row })} de atraso</p>
      <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
        <span className="tw:text-muted">Monto actual</span>
        <span className="tw:font-display tw:text-base tw:text-muted">{formatPesos({ monto: row.amountDue })}</span>
      </div>
      <PortfolioField label="Monto nuevo (con comisiones de hoy)" type="number" value={amountText} onChange={({ text }) => setAmountText(text)} />
      {last && (
        <p className="tw:m-0 tw:border-t tw:border-line tw:pt-2.5 tw:text-xs tw:text-muted">
          Último cambio: {formatPesos({ monto: last.from })} → {formatPesos({ monto: last.to })} · lo cambió {last.by} · {shortDateTime({ date: last.at })}
        </p>
      )}
      {actions.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{actions.error}</p>}
      <DialogActions
        confirmLabel="Guardar"
        savingLabel="Guardando…"
        saving={actions.saving}
        disabled={!(amount > 0)}
        onCancel={actions.close}
        onConfirm={() => actions.confirmAmount({ amount })}
      />
    </div>
  );
};

/** El diálogo, abierto solo cuando se pidió "Actualizar monto". */
export const PortfolioAmountDialog: React.FC<PortfolioDialogProps> = ({ actions }) => {
  const row = actions.dialog?.kind === 'amount' ? actions.dialog.row : null;
  return (
    <Dialog open={row !== null} title={row ? `Actualizar monto · ${portfolioRowName({ row })}` : 'Actualizar monto'} onClose={actions.close}>
      {row && <AmountUpdateForm key={`${row.numeroCredito}-${row.dueDay}`} row={row} actions={actions} />}
    </Dialog>
  );
};
