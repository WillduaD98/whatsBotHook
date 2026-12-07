// Cierre automático de la sesión del panel (spec-06 E3): por inactividad (15 min) o por duración (8 h), revisado
// cada 10 s. Los tiempos y lo que cuenta como actividad viven en lib/session.ts.
import { useEffect } from 'react';
import { addActivityListeners, createActivityTracker, readSessionStart, SESSION_CHECK_INTERVAL_MS } from '../../lib/session';
import type { SessionTimeoutInput } from '../../types/auth.types';

/** Mientras haya sesión, escucha la actividad y llama a `onExpire` cuando la sesión vence. */
export function useSessionTimeout(input: SessionTimeoutInput): void {
  const { authToken, onExpire } = input;

  useEffect(() => {
    if (!authToken) return undefined;
    const tracker = createActivityTracker(readSessionStart({ now: Date.now() }));
    const interval = window.setInterval(() => {
      if (tracker.isExpired({ now: Date.now() })) onExpire();
    }, SESSION_CHECK_INTERVAL_MS);
    const stopListening = addActivityListeners({ onActivity: tracker.markActivity });

    return () => {
      window.clearInterval(interval);
      stopListening();
    };
  }, [authToken, onExpire]);
}
