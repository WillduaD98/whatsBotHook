// Cuál ventana de comprobantes de la Cartera está abierta (spec-37): la de un cliente (botón "Comprobantes" de su
// renglón) o la de "Sin crédito ligado" (botón del encabezado).
import { useCallback, useState } from 'react';
import type { PaymentProofsDialogOpenInput, PaymentProofsDialogState, PaymentProofsDialogTarget } from '../../../types/paymentProof.types';

/** Abre una ventana con su alcance y título, o la cierra. */
export function usePaymentProofsDialog(): PaymentProofsDialogState {
  const [target, setTarget] = useState<PaymentProofsDialogTarget | null>(null);
  const open = useCallback((picked: PaymentProofsDialogOpenInput) => setTarget(picked), []);
  const close = useCallback(() => setTarget(null), []);
  return { target, open, close };
}
