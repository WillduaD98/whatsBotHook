// Un renglón de "Días inhábiles" (spec-50 E1): el día escrito completo, su nombre y de dónde sale, y "Quitar" (solo de
// hoy en adelante; el servidor también lo revisa).
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../../lib/buttons';
import { nonWorkingDayLabel } from '../../../lib/calendar';
import { longSpanishDay } from '../../../lib/chatDates';
import type { NonWorkingDayRowProps } from '../../../types/calendar.types';

/** El día y su etiqueta a la izquierda; "Quitar" a la derecha, deshabilitado si ya pasó o si se está guardando. */
export const NonWorkingDayRow: React.FC<NonWorkingDayRowProps> = ({ item, today, calendar }) => (
  <li className="tw:flex tw:items-center tw:justify-between tw:gap-3 tw:border-b tw:border-line tw:py-2">
    <div className="tw:flex tw:flex-col">
      <span className="tw:text-sm tw:text-ink">{longSpanishDay({ day: item.day })}</span>
      <span className="tw:text-xs tw:text-muted">{nonWorkingDayLabel({ item })}</span>
    </div>
    <button
      type="button"
      disabled={item.day < today || calendar.saving}
      onClick={() => void calendar.change({ action: 'REMOVE', day: item.day })}
      className={`${BUTTON_BASE_CLASS} tw:min-h-11 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-3 tw:text-sm tw:text-ink`}
    >
      Quitar
    </button>
  </li>
);
