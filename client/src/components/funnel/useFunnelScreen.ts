// Estado de la pantalla "Embudo": junta la pestaña abierta, el buscador, el filtro "N por confirmar" (spec-36), el
// tablero, la ficha "Detalles del contacto" (y su pestaña en el celular), "Mover a…", "Atendido", "Confirmar cita"
// (spec-31) y "Reagendar" (spec-45). Al confirmar un movimiento (o un bloqueo, desde FunnelPanel) se pone la ficha que
// regresó el servidor y se recarga el tablero; al marcar "Atendido", confirmar o reagendar la cita, se recargan el
// tablero y la ficha abierta.
import { useCallback, useState } from 'react';
import { contactTargetOf } from '../../lib/funnel';
import type { ApiAccessInput } from '../../types/api.types';
import type {
  FunnelCardInput,
  FunnelContactPane,
  FunnelContactPaneInput,
  FunnelContactTarget,
  FunnelLeadDetailInput,
  FunnelScreenState,
  FunnelTab,
  FunnelTabInput
} from '../../types/funnel.types';
import { useFunnelAttended } from './useFunnelAttended';
import { useFunnelBoard } from './useFunnelBoard';
import { useFunnelConfirmVisit } from './useFunnelConfirmVisit';
import { useFunnelFilters } from './useFunnelFilters';
import { useFunnelLead } from './useFunnelLead';
import { useFunnelMove } from './useFunnelMove';
import { useFunnelReschedule } from './useFunnelReschedule';

/** Todo lo que necesita la pantalla del embudo, con la sesión del panel. */
export function useFunnelScreen(input: ApiAccessInput): FunnelScreenState {
  const { authToken, onUnauthorized } = input;
  const [tab, setTab] = useState<FunnelTab>('prospectos');
  const [target, setTarget] = useState<FunnelContactTarget | null>(null);
  const [pane, setPane] = useState<FunnelContactPane>('ficha');
  const board = useFunnelBoard({ authToken, onUnauthorized, tab });
  const filters = useFunnelFilters({ board: board.board });
  const lead = useFunnelLead({ authToken, onUnauthorized, target });
  const { replace, reload: reloadLead } = lead;
  const { reload } = board;

  const applyLeadChange = useCallback(
    (changed: FunnelLeadDetailInput) => {
      replace(changed);
      void reload();
    },
    [replace, reload]
  );
  const move = useFunnelMove({ authToken, onUnauthorized, onMoved: applyLeadChange });
  const reloadLeadAndBoard = useCallback(() => {
    reloadLead();
    void reload();
  }, [reloadLead, reload]);
  const attended = useFunnelAttended({ authToken, onUnauthorized, onAttended: reloadLeadAndBoard });
  const confirmVisit = useFunnelConfirmVisit({ authToken, onUnauthorized, onConfirmed: reloadLeadAndBoard });
  const reschedule = useFunnelReschedule({ authToken, onUnauthorized, onRescheduled: reloadLeadAndBoard });
  const openDetail = useCallback((opened: FunnelCardInput) => {
    setPane('ficha');
    setTarget(contactTargetOf(opened));
  }, []);

  return {
    ...filters,
    applyLeadChange,
    tab,
    selectTab: (selected: FunnelTabInput) => setTab(selected.tab),
    board,
    lead,
    contactOpen: target !== null,
    openDetail,
    closeDetail: () => setTarget(null),
    pane,
    selectPane: (selected: FunnelContactPaneInput) => setPane(selected.pane),
    move,
    attended,
    confirmVisit,
    reschedule
  };
}
