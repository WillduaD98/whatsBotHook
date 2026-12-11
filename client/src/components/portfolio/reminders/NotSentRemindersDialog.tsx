// Ventana "Recordatorios no enviados" de la Cartera (spec-50 E3): los recordatorios automáticos que no salieron un
// día (hoy por defecto, con filtro por día), con su crédito, turno y motivo. Solo lectura.
import React, { useId } from 'react';
import { notSentReasonText, notSentTurnLabel } from '../../../lib/paymentReminderLog';
import type { NotSentReminderRowProps, NotSentRemindersProps } from '../../../types/paymentReminderLog.types';
import { Dialog } from '../../ui/Dialog';

/** El día que se ve; al cambiarlo se carga su lista. */
const DayFilter: React.FC<NotSentRemindersProps> = ({ reminders }) => {
  const id = useId();
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:text-sm">
      <label htmlFor={id} className="tw:text-muted">Día</label>
      <input
        id={id}
        type="date"
        value={reminders.data?.day ?? ''}
        onChange={(event) => reminders.changeDay({ day: event.target.value })}
        className="tw:min-h-11 tw:w-fit tw:rounded-lg tw:border tw:border-line-strong tw:bg-bg tw:px-3 tw:font-display tw:text-base tw:text-ink"
      />
    </div>
  );
};

/** Un renglón: el crédito y el turno, y abajo por qué no salió. */
const NotSentReminderRow: React.FC<NotSentReminderRowProps> = ({ item }) => (
  <li className="tw:flex tw:flex-col tw:gap-1 tw:border-b tw:border-line tw:py-3 tw:last:border-b-0">
    <span className="tw:text-sm tw:text-ink">
      <b className="tw:font-display tw:tabular-nums">{item.numeroCredito}</b> · {notSentTurnLabel({ item })}
    </span>
    <span className="tw:text-sm tw:text-muted">{notSentReasonText({ item })}</span>
  </li>
);

/** La lista del día, o "Cargando…" / el error de carga / que no hubo ninguno. */
const NotSentList: React.FC<NotSentRemindersProps> = ({ reminders }) => {
  const { data, loadError } = reminders;
  if (loadError) return <p className="tw:m-0 tw:text-sm tw:text-danger">{loadError}</p>;
  if (!data) return <p className="tw:m-0 tw:text-sm tw:text-muted">Cargando…</p>;
  if (data.items.length === 0) return <p className="tw:m-0 tw:text-sm tw:text-muted">No hay recordatorios no enviados este día.</p>;
  return (
    <ul className="tw:m-0 tw:list-none tw:p-0">
      {data.items.map((item) => (
        <NotSentReminderRow key={`${item.numeroCredito}-${item.turn}-${item.at}`} item={item} />
      ))}
    </ul>
  );
};

/** La ventana: el día y su lista. */
export const NotSentRemindersDialog: React.FC<NotSentRemindersProps> = ({ reminders }) => (
  <Dialog open={reminders.open} title="Recordatorios no enviados" onClose={reminders.close}>
    <div className="tw:flex tw:flex-col tw:gap-4">
      <DayFilter reminders={reminders} />
      <NotSentList reminders={reminders} />
    </div>
  </Dialog>
);
