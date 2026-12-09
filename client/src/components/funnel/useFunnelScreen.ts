// Estado de la pantalla "Embudo": junta la pestaña abierta, el buscador, el tablero, la ficha "Detalles del contacto"
// (y su pestaña en el celular), "Mover a…", "Atendido" y "Confirmar cita" (spec-31). Al confirmar un movimiento se pone
// la ficha que regresó el servidor y se recarga el tablero; al marcar "Atendido" o confirmar la cita, se recargan el
// tablero y la ficha abierta.
import { useCallback, useMemo, useState } from 'react';
import { contactTargetOf, filterColumns } from '../../lib/funnel';
import type { ApiAccessInput } from '../../types/api.types';
import type {
  FunnelCardInput,
  FunnelContactPane,
  FunnelContactPaneInput,
  FunnelContactTarget,
  FunnelLeadDetailInput,
  FunnelScreenState,
  FunnelSearchQueryInput,
  FunnelTab,
  FunnelTabInput
} from '../../types/funnel.types';
import { useFunnelAttended } from './useFunnelAttended';
import { useFunnelBoard } from './useFunnelBoard';
import { useFunnelConfirmVisit } from './useFunnelConfirmVisit';
import { useFunnelLead } from './useFunnelLead';
import { useFunnelMove } from './useFunnelMove';

/** Todo lo que necesita la pantalla del embudo, con la sesión del panel. */
export function useFunnelScreen(input: ApiAccessInput): FunnelScreenState {
  const { authToken, onUnauthorized } = input;
  const [tab, setTab] = useState<FunnelTab>('prospectos');
  const [query, setQueryText] = useState('');
  const [target, setTarget] = useState<FunnelContactTarget | null>(null);
  const [pane, setPane] = useState<FunnelContactPane>('ficha');
  const board = useFunnelBoard({ authToken, onUnauthorized, tab });
  const lead = useFunnelLead({ authToken, onUnauthorized, target });
  const { replace, reload: reloadLead } = lead;
  const { reload } = board;

  const onMoved = useCallback(
    (moved: FunnelLeadDetailInput) => {
      replace(moved);
      void reload();
    },
    [replace, reload]
  );
  const move = useFunnelMove({ authToken, onUnauthorized, onMoved });
  const reloadLeadAndBoard = useCallback(() => {
    reloadLead();
    void reload();
  }, [reloadLead, reload]);
  const attended = useFunnelAttended({ authToken, onUnauthorized, onAttended: reloadLeadAndBoard });
  const confirmVisit = useFunnelConfirmVisit({ authToken, onUnauthorized, onConfirmed: reloadLeadAndBoard });
  const columns = useMemo(() => filterColumns({ columns: board.board?.columns ?? [], query }), [board.board, query]);
  const openDetail = useCallback((opened: FunnelCardInput) => {
    setPane('ficha');
    setTarget(contactTargetOf(opened));
  }, []);

  return {
    tab,
    selectTab: (selected: FunnelTabInput) => setTab(selected.tab),
    query,
    setQuery: (typed: FunnelSearchQueryInput) => setQueryText(typed.query),
    board,
    columns,
    lead,
    contactOpen: target !== null,
    openDetail,
    closeDetail: () => setTarget(null),
    pane,
    selectPane: (selected: FunnelContactPaneInput) => setPane(selected.pane),
    move,
    attended,
    confirmVisit
  };
}
