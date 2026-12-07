// Panel de comprobantes de pago: lista filtrada por estado y revisión del asesor (validar con monto, rechazar…).
// Solo arma las piezas; el estado vive en usePaymentProofList/usePaymentProofReview y las llamadas en lib/paymentProof.
import React from 'react';
import type { AdminPanelProps } from '../types/api.types';
import { PaymentProofStatusSelect } from './paymentProofs/PaymentProofStatusSelect';
import { PaymentProofsTable } from './paymentProofs/PaymentProofsTable';
import { usePaymentProofList } from './paymentProofs/usePaymentProofList';
import { usePaymentProofReview } from './paymentProofs/usePaymentProofReview';

/** Revisa y valida los comprobantes que mandan los clientes por WhatsApp. */
export const PaymentProofsPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const list = usePaymentProofList({ authToken, onUnauthorized });
  const review = usePaymentProofReview({ authToken, onUnauthorized, list });

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Comprobantes de pago</div>
          <div className="stats-subtitle">Revisa y valida los comprobantes enviados por WhatsApp</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>

      <div className="stats-section">
        <PaymentProofStatusSelect list={list} />
        {list.error && <div className="stats-error" style={{ marginTop: '12px' }}>{list.error}</div>}
        <PaymentProofsTable items={list.items} review={review} authToken={authToken} onUnauthorized={onUnauthorized} />
        <div className="stats-subtitle" style={{ marginTop: '8px' }}>Total: {list.total}</div>
      </div>
    </div>
  );
};
