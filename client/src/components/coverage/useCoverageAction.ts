// Escrituras de la cobertura (altas, cambios, activar/desactivar): una a la vez, con el mensaje del servidor (los
// textos de WD: "Ya existe…", "Ya hay 9…", "El radio debe estar…") y recargando el árbol y el registro al terminar.
import { useState } from 'react';
import type { CoverageActionInput, CoverageActionRunInput, CoverageActionState } from '../../types/coverage.types';

/** Mensaje si falla sin texto del servidor. */
const SAVE_ERROR = 'Error al guardar la cobertura';

/** Manda la escritura; bien → `onSaved` y `onDone`; 401 → `onUnauthorized`; si falla, deja el mensaje. */
export function useCoverageAction(input: CoverageActionInput): CoverageActionState {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (request: CoverageActionRunInput) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await request.request();
      if (outcome.status === 'unauthorized') return input.onUnauthorized();
      request.onSaved?.();
      input.onDone();
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || SAVE_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, run: (request) => void run(request) };
}
