// "Validar comprobante" (spec-37): en lugar de la pregunta del navegador, el monto con que se valida en un campo, con
// la línea del pago que toca arriba. "Validar" lo manda por la misma ruta de siempre; "Cancelar" vuelve a la lista.
import React, { useState } from 'react';
import { duePaymentContext } from '../../../lib/paymentProof';
import { readAmountText } from '../../../lib/portfolio';
import type { PaymentProofAmountFormProps } from '../../../types/paymentProof.types';
import { DialogActions } from '../../ui/DialogActions';
import { PortfolioField } from '../PortfolioField';

/** El campo del monto (empieza en blanco) y los botones; el error del servidor, abajo del campo. */
export const PaymentProofAmountForm: React.FC<PaymentProofAmountFormProps> = ({ proof, review }) => {
  const [amountText, setAmountText] = useState('');
  const monto = readAmountText({ text: amountText });
  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <p className="tw:m-0 tw:text-sm tw:text-muted">{duePaymentContext({ proof })}</p>
      <PortfolioField label="Monto con que se valida" type="number" value={amountText} onChange={({ text }) => setAmountText(text)} />
      {review.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{review.error}</p>}
      <DialogActions
        confirmLabel="Validar"
        savingLabel="Validando…"
        saving={review.saving}
        disabled={!(monto > 0)}
        onCancel={review.cancelValidation}
        onConfirm={() => review.confirmValidation({ monto })}
      />
    </div>
  );
};
