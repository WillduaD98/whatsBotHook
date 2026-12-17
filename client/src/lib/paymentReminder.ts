// Recordatorio de pago desde el chat del panel: los tipos con su botón, qué datos pide cada uno, la revisión de la
// ventana antes de mandar y la llamada al servidor (respuesta revisada con su schema, spec-08). Movido tal cual de
// ChatWindow.tsx.
import { messageDtoSchema } from '../schemas/message.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type { MessageDto } from '../types/message.types';
import type {
  PaymentReminderField,
  PaymentReminderFieldCheckInput,
  PaymentReminderForm,
  PaymentReminderFormDefaultsInput,
  PaymentReminderFormInput,
  PaymentReminderFormOutcome,
  PaymentReminderRequestInput
} from '../types/paymentReminder.types';
import { readSchemaResponse } from './apiResponse';
import { SENT_MESSAGE_ERROR_MESSAGE } from './message';
import { MISSING_FIELD_LABELS } from './paymentReminderLog';

/** Tipos de recordatorio con el texto de su botón, en el orden de la ventana. */
export const PAYMENT_REMINDER_KIND_OPTIONS = [
  { kind: 'antes', label: 'Antes del pago' },
  { kind: 'hoy', label: 'El día de pago' },
  { kind: 'atraso', label: 'Pago atrasado' },
  { kind: 'atraso2', label: 'Atraso día 2' },
  { kind: 'atrasolargo', label: 'Atraso Largo' }
] as const;

/** Datos que pide (y muestra) cada tipo, en el orden del mensaje "Faltan campos". */
export const PAYMENT_REMINDER_REQUIRED_FIELDS = {
  antes: ['nombre', 'fecha', 'monto', 'clabe', 'referencia'],
  hoy: ['monto', 'clabe', 'referencia'],
  atraso: ['clabe', 'referencia'],
  atraso2: ['nombre', 'clabe', 'referencia'],
  atrasolargo: ['nombre', 'clabe', 'referencia']
} as const;

/** Campos de texto de la ventana, en su orden, con su etiqueta y su ejemplo. El número siempre se muestra. */
export const PAYMENT_REMINDER_INPUTS = [
  { field: 'numero', label: 'Número de teléfono (con lada, ej. 5214771234567)', placeholder: '5214771234567' },
  { field: 'nombre', label: 'Nombre del cliente', placeholder: 'María' },
  { field: 'fecha', label: 'Fecha de pago', placeholder: '05/09/2026' },
  { field: 'monto', label: 'Monto (solo número, el "$" ya va en la plantilla)', placeholder: '1,500.00' },
  { field: 'clabe', label: 'CLABE interbancaria', placeholder: '012345678901234567' },
  { field: 'referencia', label: 'Número de concepto', placeholder: 'FAC-000123' }
] as const;

/** La ventana recién abierta: el número del chat, tipo "antes" y los datos vacíos. */
export function emptyPaymentReminderForm(input: PaymentReminderFormDefaultsInput): PaymentReminderForm {
  return { numero: input.waId, nombre: '', fecha: '', monto: '', clabe: '', referencia: '', tipo: 'antes' };
}

/** La ventana muestra ese campo: el número siempre; los datos, solo si el tipo elegido los pide. */
export function showsInput(input: PaymentReminderFieldCheckInput): boolean {
  if (input.field === 'numero') return true;
  const requiredFields: readonly PaymentReminderField[] = PAYMENT_REMINDER_REQUIRED_FIELDS[input.form.tipo];
  return requiredFields.includes(input.field);
}

/** Revisa la ventana: falta el número o faltan datos del tipo → mensaje; si no, los datos sin espacios a los lados. */
export function checkPaymentReminderForm(input: PaymentReminderFormInput): PaymentReminderFormOutcome {
  const { form } = input;
  const numero = form.numero.trim();
  if (!numero) return { ok: false, message: 'Falta el número de teléfono' };
  const fields = {
    nombre: form.nombre.trim(),
    fecha: form.fecha.trim(),
    monto: form.monto.trim(),
    clabe: form.clabe.trim(),
    referencia: form.referencia.trim()
  };
  const missing = PAYMENT_REMINDER_REQUIRED_FIELDS[form.tipo].filter((field) => !fields[field]);
  if (missing.length > 0) return { ok: false, message: 'Faltan campos: ' + missing.map((field) => MISSING_FIELD_LABELS[field]).join(', ') };
  return { ok: true, numero, fields };
}

/** Manda el recordatorio al número capturado y devuelve el mensaje guardado. */
export async function sendPaymentReminder(input: PaymentReminderRequestInput): Promise<ApiOutcome<MessageDto>> {
  const response = await apiFetch({
    path: `/api/chats/${encodeURIComponent(input.numero)}/payment-reminder`,
    method: 'POST',
    token: input.authToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tipo: input.tipo, ...input.fields })
  });
  return readSchemaResponse({ response, schema: messageDtoSchema, invalidMessage: SENT_MESSAGE_ERROR_MESSAGE });
}
