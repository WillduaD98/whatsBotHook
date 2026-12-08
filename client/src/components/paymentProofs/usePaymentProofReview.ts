// Revisión de comprobantes desde el panel: cambia el estado de uno (pidiendo el monto al validar) y recarga la lista.
import { useState } from 'react';
import { askValidatedMonto, PAYMENT_PROOF_UPDATE_ERROR_MESSAGE, reviewPaymentProof } from '../../lib/paymentProof';
import type { PaymentProofReview, PaymentProofStatusChangeInput, UsePaymentProofReviewInput } from '../../types/paymentProof.types';

/** Cambio de estado de a uno a la vez; si el asesor cancela el monto al validar, no se manda nada. */
export function usePaymentProofReview(input: UsePaymentProofReviewInput): PaymentProofReview {
  const { authToken, onUnauthorized, list } = input;
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const changeStatus = async (change: PaymentProofStatusChangeInput) => {
    if (updatingId) return;
    const proof = list.items.find((item) => item.id === change.id);
    const monto = change.status === 'validado' ? askValidatedMonto({ proof }) : undefined;
    if (monto === null) return;

    setUpdatingId(change.id);
    list.setError(null);
    try {
      const outcome = await reviewPaymentProof({ ...change, monto, authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      await list.reload();
    } catch (e: unknown) {
      list.setError(e instanceof Error ? e.message : PAYMENT_PROOF_UPDATE_ERROR_MESSAGE);
    } finally {
      setUpdatingId(null);
    }
  };

  return { updatingId, changeStatus };
}
