// Estado del tablero del embudo: carga la pestaña abierta al entrar o al cambiar de pestaña, y se recarga después de
// mover a alguien (no hay movimiento optimista: lo que se ve es lo que dice el servidor).
import { useCallback, useEffect, useState } from 'react';
import { fetchFunnelBoard, FUNNEL_BOARD_ERROR_MESSAGE } from '../../lib/funnel';
import type { FunnelBoardDto, FunnelBoardHookInput, FunnelBoardState } from '../../types/funnel.types';

/** El tablero de la pestaña; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useFunnelBoard(input: FunnelBoardHookInput): FunnelBoardState {
  const { authToken, onUnauthorized, tab } = input;
  const [board, setBoard] = useState<FunnelBoardDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchFunnelBoard({ authToken, tab });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setBoard(outcome.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : FUNNEL_BOARD_ERROR_MESSAGE);
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized, tab]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { board, loading, error, reload };
}
