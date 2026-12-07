// Estado de "Mover a…": la tarjeta por mover (desde el botón o al soltarla en una columna), lo elegido, el envío y
// el texto de error del servidor. Nada cambia en el tablero hasta que el servidor confirma; cancelar solo limpia.
import { useCallback, useState } from 'react';
import { FUNNEL_MOVE_ERROR_MESSAGE, moveFunnelLead, toMoveBody } from '../../lib/funnel';
import type {
  FunnelMoveChoiceInput,
  FunnelMoveHookInput,
  FunnelMoveState,
  FunnelOpenMoveInput,
  FunnelPendingMove
} from '../../types/funnel.types';

/** Abre, elige, cancela y confirma un movimiento; al confirmarlo avisa con `onMoved` y la ficha nueva. */
export function useFunnelMove(input: FunnelMoveHookInput): FunnelMoveState {
  const { authToken, onUnauthorized, onMoved } = input;
  const [pending, setPending] = useState<FunnelPendingMove | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback((request: FunnelOpenMoveInput) => {
    setError(null);
    setPending({ card: request.card, choice: request.to ? { to: request.to, lostReason: null } : null });
  }, []);
  const choose = useCallback((picked: FunnelMoveChoiceInput) => {
    setPending((current) => (current ? { ...current, choice: picked.choice } : current));
  }, []);
  const close = useCallback(() => setPending(null), []);

  const confirm = useCallback(async () => {
    const { leadId, stage } = pending?.card ?? {};
    if (!pending?.choice || !leadId || !stage) return;
    setSaving(true);
    setError(null);
    try {
      const outcome = await moveFunnelLead({ authToken, leadId, body: toMoveBody({ from: stage, choice: pending.choice }) });
      if (outcome.status === 'unauthorized') onUnauthorized();
      else if (outcome.status === 'rejected') setError(outcome.message);
      else {
        setPending(null);
        onMoved({ detail: outcome.data });
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : FUNNEL_MOVE_ERROR_MESSAGE);
    } finally {
      setSaving(false);
    }
  }, [pending, authToken, onUnauthorized, onMoved]);

  return { pending, saving, error, open, choose, close, confirm };
}
