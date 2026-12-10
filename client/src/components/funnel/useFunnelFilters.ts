// Filtros del tablero del embudo, en lo ya cargado (sin pedir al servidor): el buscador por nombre o número y el filtro
// "N por confirmar" (spec-36), que deja solo las tarjetas con la marca. Entrega las columnas ya filtradas.
import { useMemo, useState } from 'react';
import { filterColumns } from '../../lib/funnel';
import type { FunnelFiltersHookInput, FunnelFiltersState, FunnelSearchQueryInput } from '../../types/funnel.types';

/** Lo escrito, si va el filtro "Por confirmar", cómo cambiarlos y las columnas que quedan. */
export function useFunnelFilters(input: FunnelFiltersHookInput): FunnelFiltersState {
  const { board } = input;
  const [query, setQueryText] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const columns = useMemo(
    () => filterColumns({ columns: board?.columns ?? [], query, pendingOnly }),
    [board, query, pendingOnly]
  );

  return {
    query,
    setQuery: (typed: FunnelSearchQueryInput) => setQueryText(typed.query),
    pendingOnly,
    togglePendingOnly: () => setPendingOnly((current) => !current),
    columns
  };
}
