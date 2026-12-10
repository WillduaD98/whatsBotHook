// Doble confirmación de "Descartar" (spec-40, contra el dedazo): la ventana cambia a la pregunta, con la línea del pago
// que toca para saber cuál es. "Sí, descartar" lo manda; "Cancelar" vuelve a la lista sin cambiar nada.
import React from 'react';
import { PAYMENT_PROOF_DISCARD_QUESTION, duePaymentContext } from '../../../lib/paymentProof';
import type { PaymentProofDiscardConfirmProps } from '../../../types/paymentProof.types';
import { DialogActions } from '../../ui/DialogActions';

/** La pregunta, el comprobante del que se trata, el error del servidor si hubo y los botones. */
export const PaymentProofDiscardConfirm: React.FC<PaymentProofDiscardConfirmProps> = ({ discard }) => (
  <div className="tw:flex tw:flex-col tw:gap-4">
    <p className="tw:m-0 tw:text-sm tw:text-ink">{PAYMENT_PROOF_DISCARD_QUESTION}</p>
    {discard.discarding && <p className="tw:m-0 tw:text-sm tw:text-muted">{duePaymentContext({ proof: discard.discarding })}</p>}
    {discard.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{discard.error}</p>}
    <DialogActions
      confirmLabel="Sí, descartar"
      savingLabel="Descartando…"
      saving={discard.saving}
      disabled={false}
      onCancel={discard.cancelDiscard}
      onConfirm={discard.confirmDiscard}
    />
  </div>
);
