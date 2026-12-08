// Tabla de comprobantes del panel: quién lo mandó (nombre y número, spec-16), número de crédito, comprobante
// (miniatura o enlace), estado y botones para cambiarlo.
import React from 'react';
import { contactName, contactPhoneHint } from '../../lib/contactName';
import { toDownloadFilename } from '../../lib/media';
import { PAYMENT_PROOF_MANUAL_STATUSES, PAYMENT_PROOF_STATUS_LABELS } from '../../lib/paymentProof';
import type { PaymentProofMediaProps, PaymentProofRowProps, PaymentProofsTableProps } from '../../types/paymentProof.types';
import { AuthedMedia } from '../AuthedMedia';

/** Imagen en miniatura (se abre en otra pestaña) o, si es PDF u otro archivo, un enlace para descargarlo. */
const PaymentProofMedia: React.FC<PaymentProofMediaProps> = ({ proof, authToken, onUnauthorized }) => (
  <AuthedMedia mediaUrl={proof.mediaUrl} authToken={authToken} onUnauthorized={onUnauthorized}>
    {(url) =>
      (proof.mimeType ?? '').startsWith('image/') ? (
        <img
          src={url}
          alt="comprobante"
          style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '6px', cursor: 'pointer' }}
          onClick={() => window.open(url, '_blank')}
        />
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          download={toDownloadFilename({ mediaUrl: proof.mediaUrl, kind: 'comprobante', date: proof.createdAt })}
        >
          Ver comprobante
        </a>
      )
    }
  </AuthedMedia>
);

/** Un comprobante con los botones "Marcar …" de los estados que no tiene. */
const PaymentProofRow: React.FC<PaymentProofRowProps> = ({ proof, review, authToken, onUnauthorized }) => (
  <tr>
    <td>
      {contactName(proof)}
      {contactPhoneHint(proof) ? <div className="tw:text-xs tw:text-(--text-secondary)">{contactPhoneHint(proof)}</div> : null}
    </td>
    <td>{proof.numeroCredito || proof.creditNumber || '—'}</td>
    <td>
      <PaymentProofMedia proof={proof} authToken={authToken} onUnauthorized={onUnauthorized} />
    </td>
    <td>{PAYMENT_PROOF_STATUS_LABELS[proof.status]}</td>
    <td>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {PAYMENT_PROOF_MANUAL_STATUSES.filter((status) => status !== proof.status).map((status) => (
          <button
            key={status}
            className="stats-button"
            disabled={review.updatingId === proof.id}
            onClick={() => void review.changeStatus({ id: proof.id, status })}
          >
            Marcar {PAYMENT_PROOF_STATUS_LABELS[status]}
          </button>
        ))}
      </div>
    </td>
  </tr>
);

/** Tabla con un renglón por comprobante. */
export const PaymentProofsTable: React.FC<PaymentProofsTableProps> = ({ items, review, authToken, onUnauthorized }) => (
  <div className="stats-table__wrap" style={{ marginTop: '12px' }}>
    <table className="stats-table">
      <thead>
        <tr>
          <th>Cliente</th>
          <th>Número de crédito</th>
          <th>Comprobante</th>
          <th style={{ width: '110px' }}>Estado</th>
          <th style={{ width: '220px' }}>Acciones</th>
        </tr>
      </thead>
      <tbody>
        {items.map((proof) => (
          <PaymentProofRow key={proof.id} proof={proof} review={review} authToken={authToken} onUnauthorized={onUnauthorized} />
        ))}
      </tbody>
    </table>
  </div>
);
