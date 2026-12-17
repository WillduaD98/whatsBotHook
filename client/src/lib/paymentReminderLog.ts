// "Recordatorios no enviados" de la Cartera (spec-50 E3): la llamada al servidor (la lista de un día) con la respuesta
// revisada por su schema, y los textos de cada renglón: el turno, el motivo y los datos que faltaban en español (Bordes
// 9: nunca el nombre técnico). Todos los textos de la ventana, aprobados por WD (2026-12-11; los del gancho de
// renovación, spec-55 E2, el 2026-12-14).
import { paymentReminderNotSentListSchema } from '../schemas/paymentReminderLog.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  NotSentReminderItemInput,
  NotSentRemindersRequestInput,
  PaymentReminderNotSentListDto,
  PaymentReminderTurn,
  ReminderMissingField
} from '../types/paymentReminderLog.types';
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';

/** Mensaje si la lista no carga o llega con una forma inesperada. */
export const NOT_SENT_REMINDERS_LOAD_ERROR_MESSAGE = 'Error al cargar los recordatorios no enviados';

/** Cómo se nombra cada turno en la lista. */
const TURN_LABELS: Readonly<Record<PaymentReminderTurn, string>> = {
  ANTES_2: '2 días antes',
  ANTES_1: '1 día antes',
  DIA_MANANA: 'Día del pago, 9:00',
  DIA_TARDE: 'Día del pago, 18:00',
  ATRASO_1: '1 día de atraso',
  ATRASO_2: '2 días de atraso',
  MOROSO: 'Moroso',
  GANCHO_RENOVACION: 'Gancho de renovación'
};

/**
 * Cómo se dice cada dato que faltaba (Bordes 9), nunca el nombre técnico. Una sola fuente: también la usa la ventana
 * del recordatorio de pago en su "Faltan campos: …" (spec-63, WD 2026-12-17).
 */
export const MISSING_FIELD_LABELS: Readonly<Record<ReminderMissingField, string>> = {
  nombre: 'nombre',
  fecha: 'fecha',
  monto: 'monto',
  clabe: 'CLABE',
  referencia: 'número de concepto',
  racha: 'racha'
};

/** La lista de los recordatorios no enviados del día pedido (sin día, hoy). */
export async function fetchNotSentReminders(input: NotSentRemindersRequestInput): Promise<ApiOutcome<PaymentReminderNotSentListDto>> {
  const query = input.day === null ? '' : `?day=${encodeURIComponent(input.day)}`;
  const response = await apiFetch({ path: `/api/portfolio/reminders/not-sent${query}`, token: input.authToken });
  return readSchemaResponse({ response, schema: paymentReminderNotSentListSchema, invalidMessage: NOT_SENT_REMINDERS_LOAD_ERROR_MESSAGE });
}

/** El turno del renglón en palabras ("1 día de atraso"). */
export function notSentTurnLabel(input: NotSentReminderItemInput): string {
  return TURN_LABELS[input.item.turn];
}

/** Por qué no salió, con los textos aprobados por WD (spec-50): los datos que faltaban y el motivo de Meta incluidos. */
export function notSentReasonText(input: NotSentReminderItemInput): string {
  const { item } = input;
  switch (item.reason) {
    case 'SIN_TELEFONO':
      return 'Sin teléfono';
    case 'FALTAN_DATOS':
      return `Faltan datos: ${item.missingFields.map((field) => MISSING_FIELD_LABELS[field]).join(', ')}`;
    case 'TOPE_PLANTILLAS':
      return 'Llegó al tope de 3 plantillas por hora';
    case 'META_RECHAZO':
      return `WhatsApp lo rechazó: ${item.metaReason ?? ''}`;
    case 'FUERA_DE_VENTANA':
      return 'No salió a tiempo';
    case 'ENVIO_INCIERTO':
      return 'No sabemos si salió: revisa el chat';
    case 'FALTA_IMAGEN_NIVEL':
      return `Falta la imagen del nivel ${String(item.level)}`;
    case 'SUBIDA_IMAGEN_FALLO':
      return 'No se pudo subir la imagen a WhatsApp';
  }
}
