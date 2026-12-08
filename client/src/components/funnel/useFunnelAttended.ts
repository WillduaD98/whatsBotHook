// Estado de "Atendido" (spec-14 A4b): la tarjeta por confirmar, el envío y el texto de error del servidor. Nada
// cambia en el tablero hasta que el servidor confirma; cancelar solo limpia.
import { useCallback, useState } from 'react';
import { FUNNEL_ATTENDED_ERROR_MESSAGE, releaseAttention } from '../../lib/funnel';
import type {
  FunnelAttendedHookInput,
  FunnelAttendedState,
  FunnelAttentionCard,
  FunnelOpenAttendedInput
} from '../../types/funnel.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, cancela y confirma "Atendido"; al confirmarlo cierra el diálogo y avisa con `onAttended`. */
export function useFunnelAttended(input: FunnelAttendedHookInput): FunnelAttendedState {
  const { authToken, onUnauthorized, onAttended } = input;
  const [pending, setPending] = useState<FunnelAttentionCard | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: FUNNEL_ATTENDED_ERROR_MESSAGE });

  const open = useCallback(
    (request: FunnelOpenAttendedInput) => {
      clearError();
      setPending(request.card);
    },
    [clearError]
  );
  const close = useCallback(() => setPending(null), []);

  const confirm = useCallback(async () => {
    if (!pending) return;
    const { conversationId } = pending.attention;
    await run({
      send: () => releaseAttention({ authToken, conversationId }),
      onDone: () => {
        setPending(null);
        onAttended();
      }
    });
  }, [pending, authToken, run, onAttended]);

  return { pending, saving, error, open, close, confirm };
}
