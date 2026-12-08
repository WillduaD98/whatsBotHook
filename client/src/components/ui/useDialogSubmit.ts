// Envío al servidor desde un diálogo de las pantallas nuevas (spec-14): marca que se está mandando, y según la
// respuesta avisa que la sesión venció, muestra el texto del servidor o sigue con `onDone`. Lo usan "Mover a…" y
// "Atendido".
import { useCallback, useState } from 'react';
import type { DialogSubmitHookInput, DialogSubmitRunInput, DialogSubmitState } from '../../types/dialog.types';

/** El estado del envío (mandando y error) y `run`, que manda y maneja la respuesta. */
export function useDialogSubmit(input: DialogSubmitHookInput): DialogSubmitState {
  const { onUnauthorized, fallbackMessage } = input;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clearError = useCallback(() => setError(null), []);

  const run = useCallback(
    async <TData>(request: DialogSubmitRunInput<TData>) => {
      setSaving(true);
      setError(null);
      try {
        const outcome = await request.send();
        if (outcome.status === 'unauthorized') onUnauthorized();
        else if (outcome.status === 'rejected') setError(outcome.message);
        else request.onDone({ data: outcome.data });
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : fallbackMessage);
      } finally {
        setSaving(false);
      }
    },
    [onUnauthorized, fallbackMessage]
  );

  return { saving, error, clearError, run };
}
