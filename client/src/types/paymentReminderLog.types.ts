// Types de "Recordatorios no enviados" de la Cartera (spec-50 E3): la lista de un día que manda el servidor (sale de
// su schema), la llamada para leerla, el estado de la ventana y las props de sus piezas. Solo types.
import type { z } from 'zod';
import type {
  paymentReminderNotSentListSchema,
  paymentReminderNotSentReasonSchema,
  paymentReminderNotSentSchema,
  paymentReminderTurnSchema,
  reminderMissingFieldSchema
} from '../schemas/paymentReminderLog.schema';
import type { AdminPanelProps } from './api.types';

/** El turno de un recordatorio de pago. */
export type PaymentReminderTurn = z.output<typeof paymentReminderTurnSchema>;

/** Por qué no salió un recordatorio. */
export type PaymentReminderNotSentReason = z.output<typeof paymentReminderNotSentReasonSchema>;

/** Un dato que faltaba para mandarlo. */
export type ReminderMissingField = z.output<typeof reminderMissingFieldSchema>;

/** Un recordatorio no enviado. */
export type PaymentReminderNotSentDto = z.output<typeof paymentReminderNotSentSchema>;

/** La lista de un día. */
export type PaymentReminderNotSentListDto = z.output<typeof paymentReminderNotSentListSchema>;

/** Entrada de la lectura de la lista: la sesión y el día (`null` → hoy, lo decide el servidor). */
export type NotSentRemindersRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  day: string | null;
};

/** Entrada de las etiquetas de un renglón: el recordatorio no enviado. */
export type NotSentReminderItemInput = {
  item: PaymentReminderNotSentDto;
};

/** Entrada del cambio de día de la ventana. */
export type NotSentDayChangeInput = {
  day: string;
};

/** Estado de la ventana "Recordatorios no enviados": abierta, la lista del día y el error de carga. */
export type NotSentRemindersState = {
  open: boolean;
  data: PaymentReminderNotSentListDto | null;
  loadError: string | null;
  show: () => void;
  close: () => void;
  changeDay: (input: NotSentDayChangeInput) => void;
};

/** Props de las piezas de la ventana: su estado. */
export type NotSentRemindersProps = {
  reminders: NotSentRemindersState;
};

/** Props de un renglón de la lista. */
export type NotSentReminderRowProps = NotSentReminderItemInput;
