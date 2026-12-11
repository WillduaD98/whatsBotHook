// "Agregar día" de "Días inhábiles" (spec-50 E1): un día de hoy en adelante que se vuelve inhábil. El servidor responde
// la lista de su año (ya con el día) y la ventana pasa a ese año.
import React, { useId, useState } from 'react';
import { BUTTON_FILLED_CLASS } from '../../../lib/buttons';
import type { NonWorkingDaysProps } from '../../../types/calendar.types';

/** La fecha (desde hoy) y el botón; el día queda escrito, así un rechazo se corrige sin volver a elegirlo. */
export const NonWorkingDayAddForm: React.FC<NonWorkingDaysProps> = ({ calendar }) => {
  const id = useId();
  const [day, setDay] = useState('');
  const today = calendar.data?.today ?? '';
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void calendar.change({ action: 'ADD', day });
      }}
      className="tw:flex tw:flex-wrap tw:items-end tw:gap-2.5"
    >
      <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
        <label htmlFor={id} className="tw:text-muted">Día</label>
        <input
          id={id}
          type="date"
          min={today}
          value={day}
          onChange={(event) => setDay(event.target.value)}
          className="tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-bg tw:px-3 tw:font-display tw:text-base tw:text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={day === '' || day < today || calendar.saving}
        className={`${BUTTON_FILLED_CLASS} tw:min-h-11 tw:rounded-lg tw:bg-accent tw:px-4 tw:text-sm tw:font-semibold tw:text-bg tw:disabled:opacity-50`}
      >
        Agregar día
      </button>
    </form>
  );
};
