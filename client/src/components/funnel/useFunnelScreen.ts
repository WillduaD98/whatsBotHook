// Estado de la pantalla "Embudo": junta la pestaña abierta, el buscador, el tablero, la ficha abierta, "Mover a…" y
// "Atendido". Al confirmar un movimiento se pone la ficha que regresó el servidor y se recarga el tablero; al marcar
// "Atendido", solo se recarga.
import { useCallback, useMemo, useState } from 'react';
import { filterColumns } from '../../lib/funnel';
import type { ApiAccessInput } from '../../types/api.types';
import type {
  FunnelCardInput,
  FunnelLeadDetailInput,
  FunnelScreenState,
  FunnelSearchQueryInput,
  FunnelTab,
  FunnelTabInput
} from '../../types/funnel.types';
import { useFunnelAttended } from './useFunnelAttended';
import { useFunnelBoard } from './useFunnelBoard';
import { useFunnelLead } from './useFunnelLead';
import { useFunnelMove } from './useFunnelMove';

/** Todo lo que necesita la pantalla del embudo, con la sesión del panel. */
export function useFunnelScreen(input: ApiAccessInput): FunnelScreenState {
  const { authToken, onUnauthorized } = input;
  const [tab, setTab] = useState<FunnelTab>('prospectos');
  const [query, setQueryText] = useState('');
  const [leadId, setLeadId] = useState<string | null>(null);
  const board = useFunnelBoard({ authToken, onUnauthorized, tab });
  const lead = useFunnelLead({ authToken, onUnauthorized, leadId });
  const { replace } = lead;
  const { reload } = board;

  const onMoved = useCallback(
    (moved: FunnelLeadDetailInput) => {
      replace(moved);
      void reload();
    },
    [replace, reload]
  );
  const move = useFunnelMove({ authToken, onUnauthorized, onMoved });
  const onAttended = useCallback(() => void reload(), [reload]);
  const attended = useFunnelAttended({ authToken, onUnauthorized, onAttended });
  const columns = useMemo(() => filterColumns({ columns: board.board?.columns ?? [], query }), [board.board, query]);

  return {
    tab,
    selectTab: (selected: FunnelTabInput) => setTab(selected.tab),
    query,
    setQuery: (typed: FunnelSearchQueryInput) => setQueryText(typed.query),
    board,
    columns,
    lead,
    leadOpen: leadId !== null,
    openDetail: (opened: FunnelCardInput) => setLeadId(opened.card.leadId),
    closeDetail: () => setLeadId(null),
    move,
    attended
  };
}
