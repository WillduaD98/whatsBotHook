// Estado de "Capturar crédito nuevo" (spec-55 E3b-3): la cita abierta y lo escrito (desembolso hoy en México, monto y
// plazo de la cita), el aviso de que los dos NumeroCredito no coinciden, la cotización y guardar. Si el servidor lo
// rechaza, queda su texto; al guardarse, se cierra y la fila muestra la cita como quedó.
import { useCallback, useMemo, useState } from 'react';
import { CITA_STATUS_SAVE_ERROR_MESSAGE } from '../../lib/pilotoPanel';
import { todayInMexico } from '../../lib/prospect';
import {
  captureCitaRenewal,
  creditNumberMismatchText,
  initialRenewalForm,
  renewalCaptureOf,
  renewalTermsOf
} from '../../lib/renewalCapture';
import type {
  CitaInput,
  CitaStatusChangeHookInput,
  RenewalCaptureDraft,
  RenewalCaptureForm,
  RenewalCaptureState
} from '../../types/piloto.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';
import { useRenewalQuote } from './useRenewalQuote';

/** Abre, cierra y guarda; con la cita guardada avisa a `onSaved` para ponerla en su fila. */
export function useRenewalCapture(input: CitaStatusChangeHookInput): RenewalCaptureState {
  const { authToken, onUnauthorized, onSaved } = input;
  const [draft, setDraft] = useState<RenewalCaptureDraft | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: CITA_STATUS_SAVE_ERROR_MESSAGE });
  const form = draft?.form ?? null;
  const terms = useMemo(() => (form ? renewalTermsOf({ form }) : null), [form]);
  const quote = useRenewalQuote({ authToken, onUnauthorized, id: draft?.cita.id ?? null, terms });

  const open = useCallback(
    (opened: CitaInput) => {
      clearError();
      setDraft({ cita: opened.cita, form: initialRenewalForm({ cita: opened.cita, today: todayInMexico({ now: new Date() }) }) });
    },
    [clearError]
  );
  const close = useCallback(() => setDraft(null), []);
  const setForm = useCallback((change: Partial<RenewalCaptureForm>) => {
    setDraft((current) => current && { ...current, form: { ...current.form, ...change } });
  }, []);

  const capture = form ? renewalCaptureOf({ form }) : null;
  const submit = useCallback(async () => {
    if (!draft || !capture) return;
    await run({
      send: () => captureCitaRenewal({ authToken, id: draft.cita.id, capture }),
      onDone: ({ data }) => {
        setDraft(null);
        onSaved(data);
      }
    });
  }, [draft, capture, authToken, run, onSaved]);

  const mismatch = form ? creditNumberMismatchText({ form }) : null;
  return { draft, setForm, mismatch, canSubmit: capture !== null, quote, saving, error, open, close, submit };
}
