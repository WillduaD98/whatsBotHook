// Estado de la búsqueda de créditos del panel: pide la página al servidor, guarda resultados/total/error y busca
// los últimos cargados al abrir el panel.
import { useCallback, useEffect, useState } from 'react';
import { CREDIT_SEARCH_ERROR_MESSAGE, fetchCreditList } from '../../lib/credit';
import type { ApiAccessInput } from '../../types/api.types';
import type { CreditDto, CreditSearch, CreditSearchInput } from '../../types/credit.types';

/** Búsqueda de créditos con su estado; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useCreditSearch(input: ApiAccessInput): CreditSearch {
  const { authToken, onUnauthorized } = input;
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<CreditDto[]>([]);
  const [total, setTotal] = useState(0);

  const runSearch = useCallback(
    async (search: CreditSearchInput) => {
      setLoading(true);
      setError(null);
      try {
        const outcome = await fetchCreditList({ numeroCredito: search.numeroCredito, authToken });
        if (outcome.status === 'unauthorized') {
          onUnauthorized();
          return;
        }
        setResults(outcome.data.items);
        setTotal(outcome.data.total);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : CREDIT_SEARCH_ERROR_MESSAGE);
        setResults([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [authToken, onUnauthorized]
  );

  useEffect(() => {
    void runSearch({ numeroCredito: '' });
  }, [runSearch]);

  return { query, setQuery, loading, error, results, total, runSearch };
}
