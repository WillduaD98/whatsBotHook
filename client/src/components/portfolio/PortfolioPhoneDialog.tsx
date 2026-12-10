// Diálogo "Teléfono · {nombre}" (spec-41): el teléfono ligado al crédito y el nuevo. "Guardar" lo manda al servidor,
// que lo normaliza (52 o 521 + 10 dígitos) y rechaza con su texto si no es válido o si ya es de otro crédito activo.
// Una vez corregido aquí, el CSV ya no lo pisa.
import React, { useState } from 'react';
import { contactPhone } from '../../lib/contactName';
import { portfolioRowName } from '../../lib/portfolio';
import type { PortfolioDialogBodyProps, PortfolioDialogProps } from '../../types/portfolio.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';
import { PortfolioField } from './PortfolioField';

/** El teléfono actual, el campo del nuevo y los botones; se arma de nuevo al abrir otro renglón (empieza en blanco). */
const PhoneUpdateForm: React.FC<PortfolioDialogBodyProps> = ({ row, actions }) => {
  const [phone, setPhone] = useState('');
  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
        <span className="tw:text-muted">Teléfono actual</span>
        <span className="tw:font-display tw:text-base tw:text-muted">{row.waId ? contactPhone({ waId: row.waId }) : 'Sin teléfono'}</span>
      </div>
      <PortfolioField label="Teléfono nuevo (52 + 10 dígitos)" type="tel" value={phone} onChange={({ text }) => setPhone(text)} />
      {actions.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{actions.error}</p>}
      <DialogActions
        confirmLabel="Guardar"
        savingLabel="Guardando…"
        saving={actions.saving}
        disabled={phone.trim() === ''}
        onCancel={actions.close}
        onConfirm={() => actions.confirmPhone({ phone })}
      />
    </div>
  );
};

/** El diálogo, abierto solo cuando se pidió "Teléfono". */
export const PortfolioPhoneDialog: React.FC<PortfolioDialogProps> = ({ actions }) => {
  const row = actions.dialog?.kind === 'phone' ? actions.dialog.row : null;
  return (
    <Dialog open={row !== null} title={row ? `Teléfono · ${portfolioRowName({ row })}` : 'Teléfono'} onClose={actions.close}>
      {row && <PhoneUpdateForm key={row.numeroCredito} row={row} actions={actions} />}
    </Dialog>
  );
};
