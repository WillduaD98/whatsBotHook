// Estado de la lista de la Cartera: la pestaña, la búsqueda (se manda al servidor al darle Enter), el filtro "solo con
// comprobantes por revisar" (spec-37; se queda al cambiar de pestaña) y la página. Carga al abrir la pantalla y cada
// vez que cambian; una acción guardada o una revisión de comprobante la recarga.
import { useCallback, useEffect, useState } from 'react';
import { fetchPortfolio, PORTFOLIO_LOAD_ERROR_MESSAGE } from '../../lib/portfolio';
import type { ApiAccessInput } from '../../types/api.types';
import type { PortfolioListState, PortfolioPageDto, PortfolioTab } from '../../types/portfolio.types';

/** La pestaña pedida con sus conteos; si la sesión vence (401) avisa con `onUnauthorized`. */
export function usePortfolioList(input: ApiAccessInput): PortfolioListState {
  const { authToken, onUnauthorized } = input;
  const [tab, setTab] = useState<PortfolioTab>('today');
  const [query, setQueryText] = useState('');
  const [q, setQ] = useState('');
  const [withProofs, setWithProofs] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PortfolioPageDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchPortfolio({ authToken, tab, page, q, withProofs });
      if (outcome.status === 'unauthorized') onUnauthorized();
      else setData(outcome.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : PORTFOLIO_LOAD_ERROR_MESSAGE);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized, tab, page, q, withProofs]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    tab,
    selectTab: ({ tab: picked }) => {
      setTab(picked);
      setPage(1);
    },
    query,
    setQuery: ({ query: text }) => setQueryText(text),
    search: () => {
      setQ(query.trim());
      setPage(1);
    },
    withProofs,
    toggleWithProofs: () => {
      setWithProofs((on) => !on);
      setPage(1);
    },
    selectPage: ({ page: picked }) => setPage(picked),
    data,
    loading,
    error,
    reload
  };
}
