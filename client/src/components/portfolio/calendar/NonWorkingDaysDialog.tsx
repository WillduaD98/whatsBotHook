// Ventana "Días inhábiles" de la Cartera (spec-50 E1): los días que no se trabajan en un año (festivos de ley,
// bancarios y los agregados a mano), con "Agregar día" y "Quitar". Es el calendario único que usan la racha, los
// vencimientos y los recordatorios; solo se cambian días de hoy en adelante.
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BUTTON_BORDERLESS_CLASS } from '../../../lib/buttons';
import type { NonWorkingDaysProps } from '../../../types/calendar.types';
import { Dialog } from '../../ui/Dialog';
import { NonWorkingDayAddForm } from './NonWorkingDayAddForm';
import { NonWorkingDayRow } from './NonWorkingDayRow';

/** Clases de las flechas para cambiar de año. */
const YEAR_ARROW_CLASS = `${BUTTON_BORDERLESS_CLASS} tw:flex tw:size-11 tw:items-center tw:justify-center tw:rounded-lg tw:bg-transparent tw:text-muted tw:hover:text-ink`;

/** El año que se ve con flechas para ir al anterior o al siguiente. */
const YearSwitch: React.FC<NonWorkingDaysProps> = ({ calendar }) => (
  <div className="tw:flex tw:items-center tw:gap-2">
    <button type="button" aria-label="Año anterior" onClick={() => calendar.shiftYear({ step: -1 })} className={YEAR_ARROW_CLASS}>
      <ChevronLeft size={20} aria-hidden="true" />
    </button>
    <span className="tw:font-display tw:text-lg tw:tabular-nums">{calendar.data?.year ?? ''}</span>
    <button type="button" aria-label="Año siguiente" onClick={() => calendar.shiftYear({ step: 1 })} className={YEAR_ARROW_CLASS}>
      <ChevronRight size={20} aria-hidden="true" />
    </button>
  </div>
);

/** La lista del año, o "Cargando…" / el error de carga / que no hay días. */
const DayList: React.FC<NonWorkingDaysProps> = ({ calendar }) => {
  const { data, loadError } = calendar;
  if (loadError) return <p className="tw:m-0 tw:text-sm tw:text-danger">{loadError}</p>;
  if (!data) return <p className="tw:m-0 tw:text-sm tw:text-muted">Cargando…</p>;
  if (data.days.length === 0) return <p className="tw:m-0 tw:text-sm tw:text-muted">No hay días inhábiles este año.</p>;
  return (
    <ul className="tw:m-0 tw:list-none tw:p-0">
      {data.days.map((item) => (
        <NonWorkingDayRow key={item.day} item={item} today={data.today} calendar={calendar} />
      ))}
    </ul>
  );
};

/** La ventana: año, lista, el error de un cambio y "Agregar día". */
export const NonWorkingDaysDialog: React.FC<NonWorkingDaysProps> = ({ calendar }) => (
  <Dialog open={calendar.open} title="Días inhábiles" onClose={calendar.close}>
    <div className="tw:flex tw:flex-col tw:gap-4">
      <YearSwitch calendar={calendar} />
      <DayList calendar={calendar} />
      {calendar.error && <p className="tw:m-0 tw:text-sm tw:text-danger">{calendar.error}</p>}
      <NonWorkingDayAddForm calendar={calendar} />
    </div>
  </Dialog>
);
