// Estado de la pantalla de Estadísticas: el rango en edición, el aplicado (se pide al servidor al cambiar), los datos,
// si cargan y su error.
import { useCallback, useEffect, useState } from 'react';
import { defaultStatsRange, fetchProspectStats, STATS_ERROR_MESSAGE } from '../../lib/stats';
import type { ApiAccessInput } from '../../types/api.types';
import type { ProspectStatsDto, ProspectStatsState, StatsDateRange } from '../../types/stats.types';

/** Estadísticas del rango aplicado; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useProspectStats(input: ApiAccessInput): ProspectStatsState {
  const { authToken, onUnauthorized } = input;
  const [draft, setDraft] = useState<StatsDateRange>(() => defaultStatsRange({ now: new Date() }));
  const [applied, setApplied] = useState<StatsDateRange>(draft);
  const [data, setData] = useState<ProspectStatsDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchProspectStats({ authToken, range: applied });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setData(outcome.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : STATS_ERROR_MESSAGE);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized, applied]);

  useEffect(() => {
    void load();
  }, [load]);

  return { draft, setDraft, apply: () => setApplied(draft), data, loading, error };
}
