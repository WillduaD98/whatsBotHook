// Una llamada al servidor que dispara el operador (p. ej. subir o revisar un CSV): una a la vez, con su estado (en
// curso, error y último dato). Si la sesión vence (401) avisa con `onUnauthorized`; si falla, deja el texto del servidor
// cuando lo hubo (`ApiResponseError`) y si no (red caída, respuesta con otra forma) el mensaje de la pantalla.
import { useCallback, useState } from 'react';
import { ApiResponseError } from '../../lib/apiError';
import type { ApiRequestHookInput, ApiRequestRunInput, ApiRequestState } from '../../types/api.types';

/** Estado de una llamada del operador; `run` la manda si no hay otra en curso. */
export function useApiRequest<TData>(input: ApiRequestHookInput): ApiRequestState<TData> {
  const { onUnauthorized, errorMessage } = input;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TData | null>(null);

  const run = async (runInput: ApiRequestRunInput<TData>): Promise<TData | null> => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    try {
      const outcome = await runInput.request();
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return null;
      }
      setData(outcome.data);
      return outcome.data;
    } catch (e: unknown) {
      setError(e instanceof ApiResponseError ? e.message : errorMessage);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const reset = useCallback(() => {
    setData(null);
    setError(null);
  }, []);

  return { busy, error, data, run, reset };
}
