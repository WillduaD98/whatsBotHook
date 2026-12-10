// Un comprobante en la ventana de la Cartera (spec-37): su archivo, cuándo llegó, con qué monto se validó, su estado y
// los botones para cambiarlo. En "Sin crédito ligado" muestra además de quién es (nombre, teléfono y crédito).
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../../lib/buttons';
import { shortDateTime } from '../../../lib/chatDates';
import { contactName, contactPhoneHint } from '../../../lib/contactName';
import { PAYMENT_PROOF_MANUAL_STATUSES, PAYMENT_PROOF_STATUS_LABELS } from '../../../lib/paymentProof';
import { formatPesos } from '../../../lib/pilotoPanel';
import type { PaymentProofItemProps, PaymentProofOwnerProps } from '../../../types/paymentProof.types';
import { PaymentProofMedia } from './PaymentProofMedia';

/** Borde y texto de los botones "Marcar …". */
const STATUS_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-9 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:text-xs tw:text-ink tw:disabled:opacity-50`;

/** Quién lo mandó: su nombre (o teléfono), el teléfono si hay nombre y el crédito que dio o el de su teléfono. */
const PaymentProofOwner: React.FC<PaymentProofOwnerProps> = ({ proof }) => {
  const phoneHint = contactPhoneHint(proof);
  return (
    <p className="tw:m-0 tw:text-sm tw:text-ink">
      {contactName(proof)}
      {phoneHint && <span className="tw:text-muted"> · {phoneHint}</span>}
      <span className="tw:text-muted"> · crédito {proof.numeroCredito ?? proof.creditNumber ?? '—'}</span>
    </p>
  );
};

/** El renglón del comprobante: archivo a la izquierda; datos, estado y botones a la derecha. */
export const PaymentProofItem: React.FC<PaymentProofItemProps> = ({ proof, review, showOwner, authToken, onUnauthorized }) => (
  <li className="tw:flex tw:gap-3 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:p-3">
    <PaymentProofMedia proof={proof} authToken={authToken} onUnauthorized={onUnauthorized} />
    <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5">
      {showOwner && <PaymentProofOwner proof={proof} />}
      <p className="tw:m-0 tw:text-sm tw:text-muted">
        {shortDateTime({ date: proof.createdAt })} · {proof.monto === null ? 'sin monto' : formatPesos({ monto: proof.monto })} ·{' '}
        <b className={proof.status === 'pendiente' ? 'tw:text-warning' : 'tw:text-ink'}>{PAYMENT_PROOF_STATUS_LABELS[proof.status]}</b>
      </p>
      <div className="tw:flex tw:flex-wrap tw:gap-1.5">
        {PAYMENT_PROOF_MANUAL_STATUSES.filter((status) => status !== proof.status).map((status) => (
          <button
            key={status}
            type="button"
            disabled={review.updatingId !== null}
            onClick={() => void review.changeStatus({ proof, status })}
            className={STATUS_BUTTON_CLASS}
          >
            Marcar {PAYMENT_PROOF_STATUS_LABELS[status].toLowerCase()}
          </button>
        ))}
      </div>
    </div>
  </li>
);
