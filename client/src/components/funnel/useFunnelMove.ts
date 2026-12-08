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
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, elige, cancela y confirma un movimiento; al confirmarlo avisa con `onMoved` y la ficha nueva. */
export function useFunnelMove(input: FunnelMoveHookInput): FunnelMoveState {
  const { authToken, onUnauthorized, onMoved } = input;
  const [pending, setPending] = useState<FunnelPendingMove | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: FUNNEL_MOVE_ERROR_MESSAGE });

  const open = useCallback(
    (request: FunnelOpenMoveInput) => {
      clearError();
      setPending({ card: request.card, choice: request.to ? { to: request.to, lostReason: null } : null });
    },
    [clearError]
  );
  const choose = useCallback((picked: FunnelMoveChoiceInput) => {
    setPending((current) => (current ? { ...current, choice: picked.choice } : current));
  }, []);
  const close = useCallback(() => setPending(null), []);

  const confirm = useCallback(async () => {
    const { leadId, stage } = pending?.card ?? {};
    const choice = pending?.choice;
    if (!choice || !leadId || !stage) return;
    await run({
      send: () => moveFunnelLead({ authToken, leadId, body: toMoveBody({ from: stage, choice }) }),
      onDone: ({ data }) => {
        setPending(null);
        onMoved({ detail: data });
      }
    });
  }, [pending, authToken, run, onMoved]);

  return { pending, saving, error, open, choose, close, confirm };
}
