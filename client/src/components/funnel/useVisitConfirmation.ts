// "Cita confirmada" de una solicitud: el día elegido, el envío al servidor y su mensaje si lo rechaza (día pasado, ya
// atendida, 24 horas). Al confirmarse, avisa con `onConfirmed` y cómo le fue a C2 (el embudo muestra el aviso y
// recarga el tablero y la ficha).
import { useState } from 'react';
import { CONFIRM_VISIT_ERROR_MESSAGE, confirmProspectVisit } from '../../lib/prospect';
import type { VisitConfirmationInput, VisitConfirmationState } from '../../types/prospect.types';

/** Día de la visita y su confirmación; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useVisitConfirmation(input: VisitConfirmationInput): VisitConfirmationState {
  const { authToken, onUnauthorized, prospectId, onConfirmed } = input;
  const [visitDate, setVisitDate] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setSending(true);
    setError(null);
    try {
      const outcome = await confirmProspectVisit({ authToken, id: prospectId, visitDate });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      if (outcome.status === 'rejected') {
        setError(outcome.message);
        return;
      }
      await onConfirmed({ notice: outcome.data.notice });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : CONFIRM_VISIT_ERROR_MESSAGE);
    } finally {
      setSending(false);
    }
  };

  return { visitDate, setVisitDate, confirm, sending, error };
}
