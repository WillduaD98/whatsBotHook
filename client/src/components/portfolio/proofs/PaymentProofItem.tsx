// Un comprobante en la ventana de la Cartera (spec-37): su archivo, cuándo llegó, con qué monto se validó, su estado y
// los botones para cambiarlo; si está pendiente, también "Descartar" (spec-40). Uno descartado ya no se cambia: muestra
// "Descartado · quién · fecha". En "Sin crédito ligado" muestra además de quién es (nombre, teléfono y su
// NumeroCliente o NumeroCredito: el del crédito ligado o, si no quedó ligado, el que tecleó; spec-56 E1c).
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../../lib/buttons';
import { shortDateTime } from '../../../lib/chatDates';
import { contactName, contactPhoneHint } from '../../../lib/contactName';
import { PAYMENT_PROOF_MANUAL_STATUSES, PAYMENT_PROOF_STATUS_LABELS, discardedLine, proofLinkedCreditLabel } from '../../../lib/paymentProof';
import { formatPesos } from '../../../lib/pilotoPanel';
import type { PaymentProofActionsProps, PaymentProofItemProps, PaymentProofOwnerProps } from '../../../types/paymentProof.types';
import { PaymentProofMedia } from './PaymentProofMedia';

/** Borde y texto de los botones "Marcar …" y "Descartar". */
const STATUS_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:min-h-9 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:text-xs tw:text-ink tw:disabled:opacity-50`;

/** Quién lo mandó: su nombre (o teléfono), el teléfono si hay nombre y su crédito (el ligado o el que tecleó). */
const PaymentProofOwner: React.FC<PaymentProofOwnerProps> = ({ proof }) => {
  const phoneHint = contactPhoneHint(proof);
  const linked = proofLinkedCreditLabel({ proof });
  return (
    <p className="tw:m-0 tw:text-sm tw:text-ink">
      {contactName(proof)}
      {phoneHint && <span className="tw:text-muted"> · {phoneHint}</span>}
      {linked && <span className="tw:text-muted"> · {linked}</span>}
    </p>
  );
};

/** Los botones "Marcar …" y, si está pendiente, "Descartar"; uno descartado solo muestra quién y cuándo (es final). */
const PaymentProofActions: React.FC<PaymentProofActionsProps> = ({ proof, review, discard }) => {
  if (proof.status === 'descartado') return <p className="tw:m-0 tw:text-xs tw:text-muted">{discardedLine({ proof })}</p>;
  const busy = review.updatingId !== null || discard.saving;
  return (
    <div className="tw:flex tw:flex-wrap tw:gap-1.5">
      {PAYMENT_PROOF_MANUAL_STATUSES.filter((status) => status !== proof.status).map((status) => (
        <button key={status} type="button" disabled={busy} onClick={() => void review.changeStatus({ proof, status })} className={STATUS_BUTTON_CLASS}>
          Marcar {PAYMENT_PROOF_STATUS_LABELS[status].toLowerCase()}
        </button>
      ))}
      {proof.status === 'pendiente' && (
        <button type="button" disabled={busy} onClick={() => discard.askDiscard({ proof })} className={STATUS_BUTTON_CLASS}>
          Descartar
        </button>
      )}
    </div>
  );
};

/** El renglón del comprobante: archivo a la izquierda; datos, estado y botones a la derecha. */
export const PaymentProofItem: React.FC<PaymentProofItemProps> = ({ proof, review, discard, showOwner, authToken, onUnauthorized }) => (
  <li className="tw:flex tw:gap-3 tw:rounded-xl tw:border tw:border-line tw:bg-surface tw:p-3">
    <PaymentProofMedia proof={proof} authToken={authToken} onUnauthorized={onUnauthorized} />
    <div className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5">
      {showOwner && <PaymentProofOwner proof={proof} />}
      <p className="tw:m-0 tw:text-sm tw:text-muted">
        {shortDateTime({ date: proof.createdAt })} · {proof.monto === null ? 'sin monto' : formatPesos({ monto: proof.monto })} ·{' '}
        <b className={proof.status === 'pendiente' ? 'tw:text-warning' : 'tw:text-ink'}>{PAYMENT_PROOF_STATUS_LABELS[proof.status]}</b>
      </p>
      <PaymentProofActions proof={proof} review={review} discard={discard} />
    </div>
  </li>
);
