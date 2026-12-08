// Botones de los diálogos de las pantallas nuevas (spec-14): Cancelar cierra sin cambiar nada; el de confirmar manda
// al servidor. Lo usan "Mover a…" y "Marcar como atendido".
import React from 'react';
import { BUTTON_BASE_CLASS, BUTTON_FILLED_CLASS } from '../../lib/buttons';
import type { DialogActionsProps } from '../../types/dialog.types';

/** Cancelar / confirmar; mientras se manda, el texto de "guardando" y deshabilitado. */
export const DialogActions: React.FC<DialogActionsProps> = ({ confirmLabel, savingLabel, saving, disabled, onCancel, onConfirm }) => (
  <div className="tw:flex tw:justify-end tw:gap-2.5">
    <button type="button" onClick={onCancel} className={`${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink`}>
      Cancelar
    </button>
    <button
      type="button"
      onClick={() => void onConfirm()}
      disabled={disabled || saving}
      className={`${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-4 tw:text-sm tw:font-semibold tw:text-bg tw:disabled:opacity-50`}
    >
      {saving ? savingLabel : confirmLabel}
    </button>
  </div>
);
