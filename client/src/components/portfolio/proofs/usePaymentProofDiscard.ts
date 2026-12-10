// "Descartar" un comprobante desde la ventana de la Cartera (spec-40): el botón solo pide la doble confirmación; "Sí,
// descartar" lo manda y, al guardarse, avisa con `onReviewed` (recarga la lista y la Cartera). El cliente no recibe
// nada y no se aplica pago: eso lo cuida el servidor.
import { useCallback, useState } from 'react';
import { PAYMENT_PROOF_DISCARD_ERROR_MESSAGE, discardPaymentProof } from '../../../lib/paymentProof';
import type { PaymentProofDiscard, PaymentProofDto, PaymentProofInput, PaymentProofReviewHookInput } from '../../../types/paymentProof.types';
import { useDialogSubmit } from '../../ui/useDialogSubmit';

/** Uno a la vez; el error del servidor (p. ej. el 409 si ya no estaba pendiente) se muestra en la confirmación. */
export function usePaymentProofDiscard(input: PaymentProofReviewHookInput): PaymentProofDiscard {
  const { authToken, onUnauthorized, onReviewed } = input;
  const [discarding, setDiscarding] = useState<PaymentProofDto | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: PAYMENT_PROOF_DISCARD_ERROR_MESSAGE });

  const askDiscard = useCallback(
    (picked: PaymentProofInput) => {
      clearError();
      setDiscarding(picked.proof);
    },
    [clearError]
  );

  const confirmDiscard = useCallback(async () => {
    if (!discarding) return;
    await run({
      send: () => discardPaymentProof({ authToken, id: discarding.id }),
      onDone: () => {
        setDiscarding(null);
        onReviewed();
      }
    });
  }, [authToken, discarding, run, onReviewed]);

  const cancelDiscard = useCallback(() => {
    clearError();
    setDiscarding(null);
  }, [clearError]);

  return { discarding, saving, error, askDiscard, confirmDiscard, cancelDiscard };
}
