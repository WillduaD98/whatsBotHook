// Ventana "Reagendar" compartida: la de las visitas del embudo (spec-45) y la de las citas de renovación (spec-55 E3c).
// El día nuevo (de hoy en adelante, hora de México), Cancelar y "Reagendar"; si el servidor lo rechaza, su texto.
import React from 'react';
import { FUNNEL_RESCHEDULE_BUTTON } from '../../lib/funnelContact';
import { todayInMexico } from '../../lib/prospect';
import type { RescheduleDialogProps } from '../../types/dialog.types';
import { useNow } from '../funnel/useNow';
import { DialogActions } from './DialogActions';
import { Dialog } from './Dialog';

/** El selector del día y los botones; mientras se manda, "Reagendando…". */
export const RescheduleDialog: React.FC<RescheduleDialogProps> = ({ open, title, dayLabel, day, setDay, saving, error, close, submit }) => {
  const now = useNow();

  return (
    <Dialog open={open} title={title} onClose={close}>
      <input
        type="date"
        aria-label={dayLabel}
        className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:font-sans tw:text-sm tw:text-inherit"
        min={todayInMexico({ now })}
        value={day}
        onChange={(e) => setDay(e.target.value)}
      />
      {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
      <DialogActions
        confirmLabel={FUNNEL_RESCHEDULE_BUTTON}
        savingLabel="Reagendando…"
        saving={saving}
        disabled={!day}
        onCancel={close}
        onConfirm={submit}
      />
    </Dialog>
  );
};
