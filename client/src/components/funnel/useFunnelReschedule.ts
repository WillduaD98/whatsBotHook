// Estado de "Reagendar" en la ficha del embudo (spec-45): la solicitud abierta, el día nuevo, el envío y el texto del
// servidor si lo rechaza (día pasado, el mismo día, la cita ya cambió). Al cambiarse, se cierra, queda el texto del
// aviso al cliente (si salió o por qué no) y se recargan el tablero y la ficha.
import { useCallback, useState } from 'react';
import { rescheduledActionText, panelNoticeText } from '../../lib/panelNotice';
import { RESCHEDULE_VISIT_ERROR_MESSAGE, rescheduleProspectVisit } from '../../lib/prospect';
import type { FunnelRescheduleHookInput, FunnelRescheduleOpenInput, FunnelRescheduleState } from '../../types/visitReschedule.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, cierra y manda "Reagendar"; al cambiarse el día avisa con `onRescheduled`. */
export function useFunnelReschedule(input: FunnelRescheduleHookInput): FunnelRescheduleState {
  const { authToken, onUnauthorized, onRescheduled } = input;
  const [pending, setPending] = useState<FunnelRescheduleOpenInput | null>(null);
  const [visitDate, setVisitDate] = useState('');
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: RESCHEDULE_VISIT_ERROR_MESSAGE });

  const open = useCallback(
    (opened: FunnelRescheduleOpenInput) => {
      clearError();
      setNoticeText(null);
      setVisitDate('');
      setPending(opened);
    },
    [clearError]
  );
  const close = useCallback(() => setPending(null), []);
  const dismissNotice = useCallback(() => setNoticeText(null), []);

  const submit = useCallback(async () => {
    if (!pending || !visitDate) return;
    await run({
      send: () => rescheduleProspectVisit({ authToken, id: pending.application.id, visitDate }),
      onDone: ({ data }) => {
        setPending(null);
        setNoticeText(panelNoticeText({ notice: data.notice, action: rescheduledActionText({ day: visitDate }) }));
        onRescheduled();
      }
    });
  }, [pending, visitDate, authToken, run, onRescheduled]);

  return { pending, visitDate, setVisitDate, saving, error, noticeText, open, close, submit, dismissNotice };
}
