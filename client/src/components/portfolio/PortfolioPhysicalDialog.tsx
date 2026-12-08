// Diálogo "Pago físico · {nombre}" (spec-18): el día en que pagó (hoy de entrada) y cuánto, con lo que pasará al
// registrarlo (queda cubierto y cuál sigue, o cuánto falta). "Registrar pago" lo manda al servidor.
import React, { useState } from 'react';
import { formatPesos } from '../../lib/pilotoPanel';
import { dialogContext, physicalPaymentPreview, portfolioRowName, readAmountText } from '../../lib/portfolio';
import { todayInMexico } from '../../lib/prospect';
import type { PortfolioDialogBodyProps, PortfolioDialogProps } from '../../types/portfolio.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';
import { PortfolioField } from './PortfolioField';

/** Los campos y botones; se arma de nuevo al abrir otro renglón (empieza en blanco). */
const PhysicalPaymentForm: React.FC<PortfolioDialogBodyProps> = ({ row, actions }) => {
  const [paidOn, setPaidOn] = useState(() => todayInMexico({ now: new Date() }));
  const [amountText, setAmountText] = useState('');
  const amount = readAmountText({ text: amountText });
  const preview = physicalPaymentPreview({ row, amount });
  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <p className="tw:m-0 tw:text-sm tw:text-muted">{dialogContext({ row })} · pendiente {formatPesos({ monto: row.pending })}</p>
      <PortfolioField label="Fecha en que pagó" type="date" value={paidOn} onChange={({ text }) => setPaidOn(text)} />
      <PortfolioField label="Monto que pagó" type="number" value={amountText} onChange={({ text }) => setAmountText(text)} />
      {preview && <p className="tw:m-0 tw:text-sm tw:text-muted">{preview}</p>}
      {actions.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{actions.error}</p>}
      <DialogActions
        confirmLabel="Registrar pago"
        savingLabel="Registrando…"
        saving={actions.saving}
        disabled={!(amount > 0) || paidOn === ''}
        onCancel={actions.close}
        onConfirm={() => actions.confirmPhysical({ paidOn, amount })}
      />
    </div>
  );
};

/** El diálogo, abierto solo cuando se pidió "Pago físico". */
export const PortfolioPhysicalDialog: React.FC<PortfolioDialogProps> = ({ actions }) => {
  const row = actions.dialog?.kind === 'physical' ? actions.dialog.row : null;
  return (
    <Dialog open={row !== null} title={row ? `Pago físico · ${portfolioRowName({ row })}` : 'Pago físico'} onClose={actions.close}>
      {row && <PhysicalPaymentForm key={`${row.numeroCredito}-${row.dueDay}`} row={row} actions={actions} />}
    </Dialog>
  );
};
