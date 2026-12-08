// Diálogo "Recordatorio · {nombre}" (spec-18): confirma qué plantilla se le mandará por WhatsApp y con qué datos (los
// elige el servidor por los días de atraso) antes de enviarla.
import React from 'react';
import { formatPesos } from '../../lib/pilotoPanel';
import { dialogContext, portfolioRowName, reminderDialogText } from '../../lib/portfolio';
import type { PortfolioDialogProps } from '../../types/portfolio.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';

/** El diálogo, abierto solo cuando se pidió "Recordatorio". */
export const PortfolioReminderDialog: React.FC<PortfolioDialogProps> = ({ actions }) => {
  const row = actions.dialog?.kind === 'reminder' ? actions.dialog.row : null;
  return (
    <Dialog open={row !== null} title={row ? `Recordatorio · ${portfolioRowName({ row })}` : 'Recordatorio'} onClose={actions.close}>
      {row && (
        <div className="tw:flex tw:flex-col tw:gap-4">
          <p className="tw:m-0 tw:text-sm tw:text-muted">{dialogContext({ row })} · toca {formatPesos({ monto: row.amountDue })}</p>
          <p className="tw:m-0 tw:text-sm">{reminderDialogText({ row })}</p>
          {actions.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{actions.error}</p>}
          <DialogActions confirmLabel="Enviar" savingLabel="Enviando…" saving={actions.saving} disabled={false} onCancel={actions.close} onConfirm={actions.confirmReminder} />
        </div>
      )}
    </Dialog>
  );
};
