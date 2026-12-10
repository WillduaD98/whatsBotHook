// Revisión de comprobantes desde la ventana de la Cartera (spec-37), con la misma ruta de siempre: marcar pendiente o
// rechazado se manda de inmediato; "Validado" primero pide el monto en su diálogo y se manda al confirmarlo. Tras
// guardar, avisa con `onReviewed` (recarga la lista y la Cartera).
import { useCallback, useState } from 'react';
import { PAYMENT_PROOF_UPDATE_ERROR_MESSAGE, reviewPaymentProof } from '../../../lib/paymentProof';
import type {
  PaymentProofDto,
  PaymentProofMontoInput,
  PaymentProofReview,
  PaymentProofReviewHookInput,
  PaymentProofSendInput,
  PaymentProofStatusChangeInput
} from '../../../types/paymentProof.types';
import { useDialogSubmit } from '../../ui/useDialogSubmit';

/** Un cambio a la vez; el error del servidor se muestra en la ventana. */
export function usePaymentProofReview(input: PaymentProofReviewHookInput): PaymentProofReview {
  const { authToken, onUnauthorized, onReviewed } = input;
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [validating, setValidating] = useState<PaymentProofDto | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: PAYMENT_PROOF_UPDATE_ERROR_MESSAGE });

  const send = useCallback(
    async (change: PaymentProofSendInput) => {
      setUpdatingId(change.proof.id);
      await run({
        send: () => reviewPaymentProof({ authToken, id: change.proof.id, status: change.status, monto: change.monto }),
        onDone: () => {
          setValidating(null);
          onReviewed();
        }
      });
      setUpdatingId(null);
    },
    [authToken, run, onReviewed]
  );

  const changeStatus = async (change: PaymentProofStatusChangeInput) => {
    if (updatingId) return;
    clearError();
    if (change.status === 'validado') return setValidating(change.proof);
    await send({ ...change, monto: undefined });
  };

  const confirmValidation = async (amount: PaymentProofMontoInput) => {
    if (validating) await send({ proof: validating, status: 'validado', monto: amount.monto });
  };

  const cancelValidation = () => {
    clearError();
    setValidating(null);
  };

  return { updatingId, validating, saving, error, changeStatus, confirmValidation, cancelValidation };
}
