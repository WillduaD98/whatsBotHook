// Ventana "Reagendar" del embudo (spec-45): el día nuevo de la visita (de hoy en adelante, hora de México) y el
// botón. A diferencia de "Confirmar cita", no se bloquea pasadas las 24 h: el aviso siempre se intenta y después se
// dice si salió. Si el servidor lo rechaza, su texto. Cerrar no cambia nada.
import React from 'react';
import { FUNNEL_RESCHEDULE_BUTTON } from '../../lib/funnelContact';
import { cardTitle } from '../../lib/funnelLabels';
import { todayInMexico } from '../../lib/prospect';
import type { FunnelRescheduleDialogProps } from '../../types/visitReschedule.types';
import { DialogActions } from '../ui/DialogActions';
import { Dialog } from '../ui/Dialog';
import { useNow } from './useNow';

/** El selector del día y Cancelar / "Reagendar"; el texto del servidor si lo rechaza. */
export const FunnelRescheduleDialog: React.FC<FunnelRescheduleDialogProps> = ({ reschedule }) => {
  const { pending, visitDate, setVisitDate, saving, error, close, submit } = reschedule;
  const now = useNow();

  return (
    <Dialog open={pending !== null} title={pending ? `Reagendar cita de ${cardTitle({ card: pending.card })}` : FUNNEL_RESCHEDULE_BUTTON} onClose={close}>
      <input
        type="date"
        aria-label="Día nuevo de la visita"
        className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:font-sans tw:text-sm tw:text-inherit"
        min={todayInMexico({ now })}
        value={visitDate}
        onChange={(e) => setVisitDate(e.target.value)}
      />
      {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
      <DialogActions
        confirmLabel={FUNNEL_RESCHEDULE_BUTTON}
        savingLabel="Reagendando…"
        saving={saving}
        disabled={!visitDate}
        onCancel={close}
        onConfirm={submit}
      />
    </Dialog>
  );
};
