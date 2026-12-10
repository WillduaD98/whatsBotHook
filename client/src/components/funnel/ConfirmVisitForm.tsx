// "Cita confirmada" de una solicitud: cuánto queda de las 24 horas, el día de la visita (de hoy en adelante, hora de
// México) y el botón. Pasadas las 24 horas el botón se deshabilita con el aviso de spec-12. Lo usa la ventana
// "Confirmar cita" del embudo (spec-31; desde spec-36 es el único lugar), con el estilo del embudo (Tailwind `tw:`).
import React from 'react';
import { BUTTON_FILLED_CLASS } from '../../lib/buttons';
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
    <div className="tw:mt-3 tw:flex tw:flex-col tw:gap-2">
      <p role={windowOpen ? undefined : 'alert'} className={`tw:m-0 tw:text-sm ${windowOpen ? 'tw:text-muted' : 'tw:text-danger'}`}>
        {windowOpen ? formatRemaining({ remainingMs }) : WINDOW_CLOSED_TEXT}
      </p>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <input
          type="date"
          aria-label="Día de la visita"
          className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:font-sans tw:text-sm tw:text-inherit"
          min={todayInMexico({ now })}
          value={confirmation.visitDate}
          onChange={(e) => confirmation.setVisitDate(e.target.value)}
          disabled={!windowOpen}
        />
        <button
          type="button"
          className={`${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-4 tw:text-sm tw:font-semibold tw:text-bg tw:disabled:opacity-50`}
          onClick={() => void confirmation.confirm()}
          disabled={!canConfirm}
        >
          {confirmation.sending ? 'Confirmando...' : 'Cita confirmada'}
        </button>
      </div>
      {confirmation.error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{confirmation.error}</p>}
    </div>
  );
};
