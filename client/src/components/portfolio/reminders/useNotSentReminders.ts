// Estado de la ventana "Recordatorios no enviados" de la Cartera (spec-50 E3): si está abierta, el día que se ve y la
// lista que manda el servidor. La lista se carga al abrir (la de hoy) y al cambiar de día.
import { useEffect, useState } from 'react';
import { fetchNotSentReminders, NOT_SENT_REMINDERS_LOAD_ERROR_MESSAGE } from '../../../lib/paymentReminderLog';
import type { ApiAccessInput } from '../../../types/api.types';
import type { NotSentRemindersState, PaymentReminderNotSentListDto } from '../../../types/paymentReminderLog.types';

/** La ventana y su lista; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useNotSentReminders(input: ApiAccessInput): NotSentRemindersState {
  const { authToken, onUnauthorized } = input;
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [data, setData] = useState<PaymentReminderNotSentListDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoadError(null);
    fetchNotSentReminders({ authToken, day })
      .then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unauthorized') onUnauthorized();
        else setData(outcome.data);
      })
      .catch((e: unknown) => {
        if (active) setLoadError(e instanceof Error ? e.message : NOT_SENT_REMINDERS_LOAD_ERROR_MESSAGE);
      });
    return () => {
      active = false;
    };
  }, [open, day, authToken, onUnauthorized]);

  return {
    open,
    data,
    loadError,
    show: () => {
      setDay(null);
      setData(null);
      setOpen(true);
    },
    close: () => setOpen(false),
    changeDay: ({ day: picked }) => {
      if (picked !== '') setDay(picked);
    }
  };
}
