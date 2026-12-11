// Estado de la ventana "Confirmar cita" del embudo (spec-31): se abre desde la ficha (con su solicitud ya cargada) o
// al soltar una tarjeta en "Cita agendada" (pide su solicitud; si no se puede confirmar, queda el texto del servidor;
// si se cerró antes de que llegara, no se vuelve a abrir).
// Confirmar es lo mismo de "Solicitudes por confirmar" (ConfirmVisitForm); aquí solo se abre, se cierra, se recarga y
// queda el texto de cómo le fue a C2 ("Cita confirmada · aviso enviado", spec-48).
import { useCallback, useState } from 'react';
import { FUNNEL_LEAD_ERROR_MESSAGE, loadDropConfirmation } from '../../lib/funnel';
import { panelNoticeText, VISIT_CONFIRMED_ACTION_TEXT } from '../../lib/panelNotice';
import type { VisitConfirmedInput } from '../../types/prospect.types';
import type {
  FunnelCardInput,
  FunnelConfirmVisitHookInput,
  FunnelConfirmVisitOpenInput,
  FunnelConfirmVisitPending,
  FunnelConfirmVisitState
} from '../../types/funnel.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, cierra y termina "Confirmar cita"; al confirmarse (o si el servidor ya la movió) avisa con `onConfirmed`. */
export function useFunnelConfirmVisit(input: FunnelConfirmVisitHookInput): FunnelConfirmVisitState {
  const { authToken, onUnauthorized, onConfirmed } = input;
  const [pending, setPending] = useState<FunnelConfirmVisitPending | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const { error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: FUNNEL_LEAD_ERROR_MESSAGE });

  const close = useCallback(() => setPending(null), []);
  const dismissNotice = useCallback(() => setNoticeText(null), []);
  // Regresa una promesa porque es el `onConfirmed` de ConfirmVisitForm (la lista de spec-12 espera a recargarse).
  const done = useCallback(
    (confirmed: VisitConfirmedInput) => {
      setPending(null);
      setNoticeText(panelNoticeText({ notice: confirmed.notice, action: VISIT_CONFIRMED_ACTION_TEXT }));
      onConfirmed();
      return Promise.resolve();
    },
    [onConfirmed]
  );
  const open = useCallback(
    (opened: FunnelConfirmVisitOpenInput) => {
      clearError();
      setNoticeText(null);
      setPending(opened);
    },
    [clearError]
  );
  const openFromDrop = useCallback(
    (dropped: FunnelCardInput) => {
      const { card } = dropped;
      clearError();
      setPending({ card, application: null });
      void run({
        send: () => loadDropConfirmation({ authToken, card }),
        // Si mientras llegaba se cerró (o se abrió otra), cerrar canceló la intención: no se vuelve a abrir.
        onDone: ({ data }) => {
          const next = data.kind === 'confirm' ? { card, application: data.application } : null;
          setPending((current) => (current?.card === card ? next : current));
          if (data.kind === 'moved') onConfirmed();
        }
      });
    },
    [authToken, clearError, run, onConfirmed]
  );

  return { pending, error, noticeText, open, openFromDrop, close, done, dismissNotice };
}
