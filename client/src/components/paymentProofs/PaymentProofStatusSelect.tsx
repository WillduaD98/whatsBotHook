// Selector del estado por el que se filtra la lista de comprobantes (o "Todos").
import React from 'react';
import { isPaymentProofStatus, PAYMENT_PROOF_STATUS_OPTIONS } from '../../lib/paymentProof';
import type { PaymentProofStatusSelectProps } from '../../types/paymentProof.types';

/** Cambia el filtro de la lista; un valor que no es un estado conocido cuenta como "Todos". */
export const PaymentProofStatusSelect: React.FC<PaymentProofStatusSelectProps> = ({ list }) => (
  <div className="stats-filters" style={{ gridTemplateColumns: '1fr' }}>
    <div className="stats-filter">
      <label className="stats-label">Estado</label>
      <select
        className="stats-input"
        value={list.statusFilter}
        onChange={(e) => list.setStatusFilter(isPaymentProofStatus(e.target.value) ? e.target.value : '')}
        disabled={list.loading}
      >
        {PAYMENT_PROOF_STATUS_OPTIONS.map((option) => (
          <option key={option.value || 'todos'} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  </div>
);
