// Botones del diálogo "Mover a…": Cancelar y Confirmar; si lo elegido es Perdido por "No cumplió condiciones"
// (spec-44), el diálogo pregunta si se le avisa: "Mover sin avisar" o "Avisarle por WhatsApp" (textos de WD). Con
// Crédito colocado, Confirmar espera el monto y la frecuencia válidos (spec-46).
import React from 'react';
import { BUTTON_BASE_CLASS, BUTTON_FILLED_CLASS } from '../../lib/buttons';
import { isPlacedReady } from '../../lib/funnelPlaced';
import { asksNotEligibleNotice, NOT_ELIGIBLE_NOTIFY_LABEL, NOT_ELIGIBLE_SKIP_LABEL } from '../../lib/panelNotice';
import type { FunnelMoveDialogProps } from '../../types/funnelBoardProps.types';
import { DialogActions } from '../ui/DialogActions';

/** Clase de los botones con borde (Cancelar y "Mover sin avisar"). */
const OUTLINE_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink`;

/** Clase del botón de color ("Avisarle por WhatsApp"). */
const FILLED_BUTTON_CLASS = `${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-4 tw:text-sm tw:font-semibold tw:text-bg tw:disabled:opacity-50`;

/** Los botones según lo elegido; mientras se manda, todos deshabilitados. */
export const FunnelMoveActions: React.FC<FunnelMoveDialogProps> = ({ move }) => {
  const { pending, saving, close, confirm } = move;
  const choice = pending?.choice ?? null;
  if (!choice || !asksNotEligibleNotice({ choice })) {
    return (
      <DialogActions
        confirmLabel="Confirmar"
        savingLabel="Moviendo…"
        saving={saving}
        disabled={!choice || !pending || !isPlacedReady({ choice, placed: pending.placed })}
        onCancel={close}
        onConfirm={() => confirm({ notify: null })}
      />
    );
  }
  return (
    <div className="tw:flex tw:flex-wrap tw:justify-end tw:gap-2.5">
      <button type="button" onClick={close} className={OUTLINE_BUTTON_CLASS}>
        Cancelar
      </button>
      <button type="button" onClick={() => void confirm({ notify: false })} disabled={saving} className={OUTLINE_BUTTON_CLASS}>
        {NOT_ELIGIBLE_SKIP_LABEL}
      </button>
      <button type="button" onClick={() => void confirm({ notify: true })} disabled={saving} className={FILLED_BUTTON_CLASS}>
        {saving ? 'Moviendo…' : NOT_ELIGIBLE_NOTIFY_LABEL}
      </button>
    </div>
  );
};
