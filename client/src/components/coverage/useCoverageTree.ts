// Árbol de cobertura de la pantalla "Cobertura": se pide al abrir y cada vez que se guarda un cambio.
import { useCallback, useEffect, useState } from 'react';
import { fetchCoverageTree } from '../../lib/coverage';
import type { ApiAccessInput } from '../../types/api.types';
import type { CoverageTreeDto, CoverageTreeState } from '../../types/coverage.types';

/** Mensaje si falla sin texto del servidor. */
const TREE_ERROR = 'Error al cargar la cobertura';

/** Pide estados → ciudades → zonas; 401 → `onUnauthorized`; si falla, deja el error y el árbol como estaba. */
export function useCoverageTree(input: ApiAccessInput): CoverageTreeState {
  const { authToken, onUnauthorized } = input;
  const [tree, setTree] = useState<CoverageTreeDto>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setError(null);
    fetchCoverageTree({ authToken })
      .then((outcome) => {
        if (outcome.status === 'unauthorized') return onUnauthorized();
        setTree(outcome.data);
      })
      .catch((e: unknown) => setError((e instanceof Error && e.message) || TREE_ERROR))
      .finally(() => setLoading(false));
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { tree, loading, error, reload };
}
