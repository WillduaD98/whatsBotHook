// Ventana "Reagendar" de una cita de renovación (spec-55 E3c): la ventana compartida (`RescheduleDialog`, la misma de
// las visitas, spec-45) con la cita de la fila. El aviso al cliente siempre se intenta y después se dice si salió.
import React from 'react';
import { FUNNEL_RESCHEDULE_BUTTON } from '../../lib/funnelContact';
import type { CitaRescheduleDialogProps } from '../../types/piloto.types';
import { RescheduleDialog } from '../ui/RescheduleDialog';

/** La ventana con el nombre del cliente en el título (o su teléfono si no se sabe). */
export const CitaRescheduleDialog: React.FC<CitaRescheduleDialogProps> = ({ reschedule }) => {
  const { pending, day, setDay, saving, error, close, submit } = reschedule;
  return (
    <RescheduleDialog
      open={pending !== null}
      title={pending ? `Reagendar cita de ${pending.nombre || pending.waId}` : FUNNEL_RESCHEDULE_BUTTON}
      dayLabel="Día nuevo de la cita"
      day={day}
      setDay={setDay}
      saving={saving}
      error={error}
      close={close}
      submit={submit}
    />
  );
};
