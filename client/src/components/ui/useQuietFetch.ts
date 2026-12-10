// Lectura de un aviso que no debe estorbar a la pantalla (los del Embudo: limpieza de prospectos, spec-34, y morosos
// detectados, spec-35): pide el dato una vez por sesión. Si falla, no muestra nada; si la sesión vence (401), avisa con
// `onUnauthorized`.
import { useEffect, useState } from 'react';
import type { QuietFetchHookInput } from '../../types/api.types';

/** El dato, o `null` mientras carga o si falló. */
export function useQuietFetch<TData>(input: QuietFetchHookInput<TData>): TData | null {
  const { authToken, onUnauthorized, fetchOnce } = input;
  const [data, setData] = useState<TData | null>(null);

  useEffect(() => {
    let active = true;
    fetchOnce({ authToken })
      .then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unauthorized') {
          onUnauthorized();
          return;
        }
        setData(outcome.data);
      })
      .catch(() => {
        if (active) setData(null);
      });
    return () => {
      active = false;
    };
  }, [authToken, onUnauthorized, fetchOnce]);

  return data;
}
