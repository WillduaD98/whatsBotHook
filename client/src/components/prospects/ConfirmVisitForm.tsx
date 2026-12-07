// "Cita confirmada" de una solicitud: cuánto queda de las 24 horas, el día de la visita (de hoy en adelante, hora de
// México) y el botón. Pasadas las 24 horas el botón se deshabilita con el aviso de spec-12.
import React from 'react';
import { formatRemaining, remainingWindowMs, todayInMexico, WINDOW_CLOSED_TEXT } from '../../lib/prospect';
import type { ConfirmVisitFormProps } from '../../types/prospect.types';
import { useVisitConfirmation } from './useVisitConfirmation';

/** Selector de día y "Cita confirmada", con el tiempo que queda o el aviso de que ya no se le puede escribir. */
export const ConfirmVisitForm: React.FC<ConfirmVisitFormProps> = ({ prospect, now, authToken, onUnauthorized, onConfirmed }) => {
  const confirmation = useVisitConfirmation({ authToken, onUnauthorized, prospectId: prospect.id, onConfirmed });
  const remainingMs = remainingWindowMs({ lastUserInteractionAt: prospect.lastUserInteractionAt, now });
  const windowOpen = remainingMs > 0;
  const canConfirm = windowOpen && Boolean(confirmation.visitDate) && !confirmation.sending;

  return (
    <div style={{ marginTop: '12px', display: 'grid', gap: '6px' }}>
      <div className={windowOpen ? 'stats-subtitle' : 'stats-error'}>
        {windowOpen ? formatRemaining({ remainingMs }) : WINDOW_CLOSED_TEXT}
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="stats-input"
          type="date"
          min={todayInMexico({ now })}
          value={confirmation.visitDate}
          onChange={(e) => confirmation.setVisitDate(e.target.value)}
          disabled={!windowOpen}
        />
        <button className="stats-button stats-button--primary" onClick={() => void confirmation.confirm()} disabled={!canConfirm}>
          {confirmation.sending ? 'Confirmando...' : 'Cita confirmada'}
        </button>
      </div>
      {confirmation.error && <div className="stats-error">{confirmation.error}</div>}
    </div>
  );
};
