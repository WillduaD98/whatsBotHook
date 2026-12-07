// Types del recordatorio de pago que el asesor manda desde el chat (ventana "💳 Recordatorio de pago"). Solo types
// (§25); sus listas viven en client/src/lib/paymentReminder.ts.
import type {
  PAYMENT_REMINDER_INPUTS,
  PAYMENT_REMINDER_KIND_OPTIONS,
  PAYMENT_REMINDER_REQUIRED_FIELDS
} from '../lib/paymentReminder';
import type { ApiAccessInput } from './api.types';

/** Tipo de recordatorio (`antes`, `hoy`, `atraso`, `atraso2`, `atrasolargo`). */
export type PaymentReminderKind = (typeof PAYMENT_REMINDER_KIND_OPTIONS)[number]['kind'];

/** Un dato del recordatorio que se captura según el tipo (`nombre`, `fecha`, `monto`, `clabe`, `referencia`). */
export type PaymentReminderField = (typeof PAYMENT_REMINDER_REQUIRED_FIELDS)['antes'][number];

/** Lo que captura la ventana: el número al que se manda, el tipo y los datos (texto tal cual se escribió). */
export type PaymentReminderForm = Record<PaymentReminderField | 'numero', string> & {
  tipo: PaymentReminderKind;
};

/** Revisión de la ventana antes de mandar: lo que se manda (datos sin espacios a los lados), o el mensaje a mostrar. */
export type PaymentReminderFormOutcome =
  | { ok: true; numero: string; fields: Record<PaymentReminderField, string> }
  | { ok: false; message: string };

/** Entrada de `checkPaymentReminderForm` y de los campos de la ventana: lo capturado. */
export type PaymentReminderFormInput = {
  form: PaymentReminderForm;
};

/** Un campo de texto de la ventana: el número o un dato del recordatorio. */
export type PaymentReminderInputField = (typeof PAYMENT_REMINDER_INPUTS)[number]['field'];

/** Entrada de `showsInput`: lo capturado y el campo por el que se pregunta. */
export type PaymentReminderFieldCheckInput = PaymentReminderFormInput & {
  field: PaymentReminderInputField;
};

/** Entrada de `sendPaymentReminder`: la sesión, a qué número, de qué tipo y con qué datos. */
export type PaymentReminderRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  numero: string;
  tipo: PaymentReminderKind;
  fields: Record<PaymentReminderField, string>;
};

/** Entrada de `emptyPaymentReminderForm`: el número del chat abierto, que se pone por default. */
export type PaymentReminderFormDefaultsInput = {
  waId: string;
};
