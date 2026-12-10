// Estado de "Bloquear" / "Desbloquear" (spec-35): la tarjeta y la acción del diálogo abierto, el motivo y la nota
// elegidos, el envío y el texto de error del servidor. Nada cambia hasta que el servidor confirma; cancelar solo limpia.
import { useCallback, useState } from 'react';
import { CONTACT_BLOCK_ERROR_MESSAGE } from '../../lib/contactBlock';
import { sendContactBlock, toContactBlockRequest } from '../../lib/contactBlockActions';
import { contactTargetOf } from '../../lib/funnel';
import type {
  ContactBlockHookInput,
  ContactBlockNoteInput,
  ContactBlockOpenInput,
  ContactBlockPending,
  ContactBlockReasonInput,
  ContactBlockState
} from '../../types/contactBlock.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, llena, cancela y confirma; al confirmar avisa con `onDone` y la ficha nueva. */
export function useContactBlock(input: ContactBlockHookInput): ContactBlockState {
  const { authToken, onUnauthorized, onDone } = input;
  const [pending, setPending] = useState<ContactBlockPending | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: CONTACT_BLOCK_ERROR_MESSAGE });

  const open = useCallback(
    (request: ContactBlockOpenInput) => {
      clearError();
      setPending({ card: request.card, action: request.action, reason: null, note: '' });
    },
    [clearError]
  );
  const chooseReason = useCallback((picked: ContactBlockReasonInput) => {
    setPending((current) => (current ? { ...current, reason: picked.reason } : current));
  }, []);
  const writeNote = useCallback((typed: ContactBlockNoteInput) => {
    setPending((current) => (current ? { ...current, note: typed.note } : current));
  }, []);
  const close = useCallback(() => setPending(null), []);

  const confirm = useCallback(async () => {
    const target = pending ? contactTargetOf({ card: pending.card }) : null;
    const request = pending ? toContactBlockRequest({ pending }) : null;
    if (!target || !request) return;
    await run({
      send: () => sendContactBlock({ authToken, target, request }),
      onDone: ({ data }) => {
        setPending(null);
        onDone({ detail: data });
      }
    });
  }, [pending, authToken, run, onDone]);

  return { pending, saving, error, open, chooseReason, writeNote, close, confirm };
}
