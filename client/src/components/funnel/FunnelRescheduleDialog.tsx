// Ventana "Reagendar" del embudo (spec-45): la ventana compartida (`RescheduleDialog`) con la visita de la ficha. A
// diferencia de "Confirmar cita", no se bloquea pasadas las 24 h: el aviso siempre se intenta y después se dice si
// salió. Si el servidor lo rechaza, su texto. Cerrar no cambia nada.
import React from 'react';
import { FUNNEL_RESCHEDULE_BUTTON } from '../../lib/funnelContact';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelRescheduleDialogProps } from '../../types/visitReschedule.types';
import { RescheduleDialog } from '../ui/RescheduleDialog';

/** La ventana con el nombre de la ficha en el título. */
export const FunnelRescheduleDialog: React.FC<FunnelRescheduleDialogProps> = ({ reschedule }) => {
  const { pending, visitDate, setVisitDate, saving, error, close, submit } = reschedule;
  return (
    <RescheduleDialog
      open={pending !== null}
      title={pending ? `Reagendar cita de ${cardTitle({ card: pending.card })}` : FUNNEL_RESCHEDULE_BUTTON}
      dayLabel="Día nuevo de la visita"
      day={visitDate}
      setDay={setVisitDate}
      saving={saving}
      error={error}
      close={close}
      submit={submit}
    />
  );
};
