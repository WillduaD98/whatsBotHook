// Estado de "Reagendar" una cita de renovación (spec-55 E3c), igual que el de las visitas (spec-45): la cita abierta,
// el día nuevo, el envío y el texto del servidor si lo rechaza (día pasado, el mismo día, cerrada, ya cambió). Al
// cambiarse, se cierra, la fila muestra la cita como quedó y queda el texto del aviso al cliente (si salió o por qué no).
import { useCallback, useState } from 'react';
import { panelNoticeText, rescheduledActionText } from '../../lib/panelNotice';
import { rescheduleCita } from '../../lib/pilotoPanel';
import { RESCHEDULE_VISIT_ERROR_MESSAGE } from '../../lib/prospect';
import type { CitaInput, CitaRescheduleState, CitaStatusChangeHookInput, RenovacionCitaDto } from '../../types/piloto.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, cierra y manda "Reagendar"; con la cita guardada avisa a `onSaved` para ponerla en su fila. */
export function useCitaReschedule(input: CitaStatusChangeHookInput): CitaRescheduleState {
  const { authToken, onUnauthorized, onSaved } = input;
  const [pending, setPending] = useState<RenovacionCitaDto | null>(null);
  const [day, setDay] = useState('');
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: RESCHEDULE_VISIT_ERROR_MESSAGE });

  const open = useCallback(
    (opened: CitaInput) => {
      clearError();
      setNoticeText(null);
      setDay('');
      setPending(opened.cita);
    },
    [clearError]
  );
  const close = useCallback(() => setPending(null), []);
  const dismissNotice = useCallback(() => setNoticeText(null), []);

  const submit = useCallback(async () => {
    if (!pending || !day) return;
    await run({
      send: () => rescheduleCita({ authToken, id: pending.id, day }),
      onDone: ({ data }) => {
        const { notice, ...cita } = data;
        setPending(null);
        setNoticeText(panelNoticeText({ notice, action: rescheduledActionText({ day }) }));
        onSaved(cita);
      }
    });
  }, [pending, day, authToken, run, onSaved]);

  return { pending, day, setDay, saving, error, noticeText, open, close, submit, dismissNotice };
}
