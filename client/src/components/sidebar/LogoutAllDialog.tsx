// Confirmación de "Cerrar todas las sesiones" (spec-49) con la pregunta que aprobó WD.
import React from 'react';
import { LOGOUT_ALL_TEXTS } from '../../lib/auth';
import type { LogoutAllDialogProps } from '../../types/auth.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';

/** La pregunta, el error del servidor si lo hubo y Cancelar / "Cerrar todas" (deshabilitado mientras se manda). */
export const LogoutAllDialog: React.FC<LogoutAllDialogProps> = ({ state }) => (
  <Dialog open={state.open} title={LOGOUT_ALL_TEXTS.button} onClose={state.close}>
    <div className="tw:flex tw:flex-col tw:gap-4">
      <p className="tw:m-0 tw:text-sm">{LOGOUT_ALL_TEXTS.question}</p>
      {state.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{state.error}</p>}
      <DialogActions
        confirmLabel={LOGOUT_ALL_TEXTS.confirm}
        savingLabel={LOGOUT_ALL_TEXTS.saving}
        saving={state.saving}
        disabled={false}
        onCancel={state.close}
        onConfirm={state.confirm}
      />
    </div>
  </Dialog>
);
