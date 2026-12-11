// Diálogo "Recordatorios · {nombre}" (spec-50 E2, textos aprobados por WD): el interruptor "Con acuerdo" (para quien
// pagó una parte y llegó a un acuerdo; mientras esté activo no le salen los recordatorios automáticos de atraso; se
// quita a mano) y el beneficio guardado del recordatorio de 2 días. Cada cambio se guarda al momento; el diálogo sigue
// abierto con lo que respondió el servidor.
import React, { useId } from 'react';
import { portfolioRowName } from '../../lib/portfolio';
import type { PortfolioDialogBodyProps, PortfolioDialogProps } from '../../types/portfolio.types';
import { Dialog } from '../ui/Dialog';
import { PortfolioBenefitChoice } from './PortfolioBenefitChoice';

/** El interruptor con su ayuda (texto aprobado por WD). */
const AgreementSwitch: React.FC<PortfolioDialogBodyProps> = ({ row, actions }) => {
  const id = useId();
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5">
      <label htmlFor={id} className="tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2 tw:text-sm tw:font-semibold">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={row.reminderPrefs.withAgreement !== null}
          disabled={actions.saving}
          onChange={(event) => void actions.confirmAgreement({ on: event.target.checked })}
        />
        Con acuerdo
      </label>
      <p className="tw:m-0 tw:text-sm tw:text-muted">
        Pagó una parte y llegamos a un acuerdo. Mientras esté activo no se le mandan recordatorios de atraso.
      </p>
    </div>
  );
};

/** El diálogo, abierto solo cuando se pidió "Recordatorios". */
export const PortfolioAgreementDialog: React.FC<PortfolioDialogProps> = ({ actions }) => {
  const row = actions.dialog?.kind === 'agreement' ? actions.dialog.row : null;
  return (
    <Dialog open={row !== null} title={row ? `Recordatorios · ${portfolioRowName({ row })}` : 'Recordatorios'} onClose={actions.close}>
      {row && (
        <div className="tw:flex tw:flex-col tw:gap-5">
          <AgreementSwitch row={row} actions={actions} />
          <PortfolioBenefitChoice
            value={row.reminderPrefs.benefit}
            disabled={actions.saving}
            onChoose={(picked) => void actions.confirmBenefit(picked)}
          />
          {actions.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{actions.error}</p>}
        </div>
      )}
    </Dialog>
  );
};
