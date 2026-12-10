// Hora actual que se actualiza sola cada minuto, para que "cuánto le queda" de las 24 horas avance sin recargar (en
// "Confirmar cita" y en la marca "Por confirmar" de las tarjetas, spec-36).
import { useEffect, useState } from 'react';
import { PROSPECT_COUNTDOWN_REFRESH_MS } from '../../lib/limits';

/** El momento actual, renovado cada `PROSPECT_COUNTDOWN_REFRESH_MS`. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), PROSPECT_COUNTDOWN_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
