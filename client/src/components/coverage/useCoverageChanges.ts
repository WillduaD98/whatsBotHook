// Registro de cambios de la cobertura (quién, cuándo, qué): se pide al abrir y cada vez que se guarda un cambio.
import { useCallback, useEffect, useState } from 'react';
import { fetchCoverageChanges } from '../../lib/coverage';
import type { ApiAccessInput } from '../../types/api.types';
import type { CoverageChangeListDto, CoverageChangesState } from '../../types/coverage.types';

/** Mensaje si falla sin texto del servidor. */
const CHANGES_ERROR = 'Error al cargar los cambios';

/** Pide los últimos cambios; 401 → `onUnauthorized`; si falla, deja el error. */
export function useCoverageChanges(input: ApiAccessInput): CoverageChangesState {
  const { authToken, onUnauthorized } = input;
  const [changes, setChanges] = useState<CoverageChangeListDto>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setError(null);
    fetchCoverageChanges({ authToken })
      .then((outcome) => {
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setChanges(outcome.data);
      })
      .catch((e: unknown) => setError((e instanceof Error && e.message) || CHANGES_ERROR));
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { changes, error, reload };
}
