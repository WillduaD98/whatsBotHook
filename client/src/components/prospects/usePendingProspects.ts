// Estado de la lista de solicitudes por confirmar: carga al abrir la pantalla, se recarga al confirmar una.
import { useCallback, useEffect, useState } from 'react';
import { fetchPendingProspects, PENDING_PROSPECTS_ERROR_MESSAGE } from '../../lib/prospect';
import type { ApiAccessInput } from '../../types/api.types';
import type { PendingProspectDto, PendingProspectsState } from '../../types/prospect.types';

/** Solicitudes POR_CONFIRMAR; si la sesión vence (401) avisa con `onUnauthorized`. */
export function usePendingProspects(input: ApiAccessInput): PendingProspectsState {
  const { authToken, onUnauthorized } = input;
  const [items, setItems] = useState<PendingProspectDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchPendingProspects({ authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setItems(outcome.data.items);
      setTotal(outcome.data.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : PENDING_PROSPECTS_ERROR_MESSAGE);
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, total, loading, error, reload };
}
