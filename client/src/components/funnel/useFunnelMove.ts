// Estado de "Mover a…": la tarjeta por mover (desde el botón o al soltarla en una columna), lo elegido, el monto y la
// frecuencia de Crédito colocado (spec-46; vacíos al abrir y al elegir otra etapa), el envío, el texto de error del
// servidor y el del aviso de "No cumplió condiciones" (spec-44: si salió o por qué no). Nada cambia en el tablero
// hasta que el servidor confirma; cancelar solo limpia.
import { useCallback, useState } from 'react';
import { FUNNEL_MOVE_ERROR_MESSAGE, moveFunnelLead, toMoveBody } from '../../lib/funnel';
import { EMPTY_PLACED_DRAFT, isPlacedReady } from '../../lib/funnelPlaced';
import { LOST_MOVE_ACTION_TEXT, panelNoticeText } from '../../lib/panelNotice';
import type {
  FunnelMoveChoiceInput,
  FunnelMoveHookInput,
  FunnelMoveState,
  FunnelOpenMoveInput,
  FunnelPendingMove
} from '../../types/funnel.types';
import type { FunnelPlacedDraft } from '../../types/funnelPlaced.types';
import type { FunnelMoveConfirmInput } from '../../types/panelNotice.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/**
 * Abre, elige, cancela y confirma un movimiento (con o sin aviso); al confirmarlo avisa con `onMoved` y la ficha
 * nueva, y deja el texto del aviso hasta que se cierre o se abra otro movimiento.
 */
export function useFunnelMove(input: FunnelMoveHookInput): FunnelMoveState {
  const { authToken, onUnauthorized, onMoved } = input;
  const [pending, setPending] = useState<FunnelPendingMove | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: FUNNEL_MOVE_ERROR_MESSAGE });

  const open = useCallback(
    (request: FunnelOpenMoveInput) => {
      clearError();
      setNoticeText(null);
      const choice = request.to ? { to: request.to, lostReason: null } : null;
      setPending({ card: request.card, choice, placed: EMPTY_PLACED_DRAFT });
    },
    [clearError]
  );
  const choose = useCallback((picked: FunnelMoveChoiceInput) => {
    setPending((current) => (current ? { ...current, choice: picked.choice, placed: EMPTY_PLACED_DRAFT } : current));
  }, []);
  const setPlaced = useCallback((placed: FunnelPlacedDraft) => {
    setPending((current) => (current ? { ...current, placed } : current));
  }, []);
  const close = useCallback(() => setPending(null), []);
  const dismissNotice = useCallback(() => setNoticeText(null), []);

  const confirm = useCallback(
    async ({ notify }: FunnelMoveConfirmInput) => {
      const { leadId, stage } = pending?.card ?? {};
      const choice = pending?.choice;
      if (!pending || !choice || !leadId || !stage) return;
      const { placed } = pending;
      if (!isPlacedReady({ choice, placed })) return;
      await run({
        send: () => moveFunnelLead({ authToken, leadId, body: toMoveBody({ from: stage, choice, notify, placed }) }),
        onDone: ({ data: { notice, ...detail } }) => {
          setPending(null);
          setNoticeText(panelNoticeText({ notice, action: LOST_MOVE_ACTION_TEXT }));
          onMoved({ detail });
        }
      });
    },
    [pending, authToken, run, onMoved]
  );

  return { pending, saving, error, noticeText, open, choose, setPlaced, close, confirm, dismissNotice };
}
