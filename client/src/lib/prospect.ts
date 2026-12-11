// Solicitudes por confirmar en el panel (spec-12; desde spec-36 viven en el embudo): "Cita confirmada" y "Reagendar"
// (spec-45) con la respuesta revisada por su schema, el día de hoy en México (mínimo del selector, sin librería),
// cuánto queda de las 24 horas y los textos de la solicitud en la ficha del embudo.
import { visitWithNoticeSchema } from '../schemas/panelNotice.schema';
import { prospectNotifyFailedSchema } from '../schemas/prospect.schema';
import type { ApiErrorMessageInput } from '../types/api.types';
import type {
  ConfirmVisitOutcome,
  ConfirmVisitRequestInput,
  FlagsLabelInput,
  NowDateInput,
  OpenDays,
  OpenDaysInput,
  ProspectFlag,
  RemainingMsInput,
  RemainingWindowInput,
  VisitDayPostInput
} from '../types/prospect.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { WHATSAPP_FREE_TEXT_WINDOW_MS } from './limits';

/** Mensaje si la confirmación llega con una forma inesperada. */
export const CONFIRM_VISIT_ERROR_MESSAGE = 'Error al confirmar la cita';

/** Mensaje si "Reagendar" falla sin texto del servidor o llega con una forma inesperada. */
export const RESCHEDULE_VISIT_ERROR_MESSAGE = 'Error al reagendar la cita';

/** Aviso cuando ya pasaron las 24 horas (texto de spec-12). */
export const WINDOW_CLOSED_TEXT = 'Pasaron 24 horas desde su último mensaje: WhatsApp no deja escribirle. Espera a que vuelva a escribir.';

/**
 * Aviso cuando "Cita confirmada" responde 502 `PROSPECT_NOTIFY_FAILED`: C2 no salió y el servidor ya regresó la
 * solicitud a pendiente (texto aprobado por WD, spec-12). Cualquier otro 5xx muestra el error genérico.
 */
export const VISIT_NOTICE_FAILED_TEXT =
  'No pudimos avisarle al cliente por WhatsApp. La solicitud sigue pendiente; intenta confirmar de nuevo.';

/** Respuestas del servidor que traen un mensaje para mostrar tal cual: día pasado, no existe, ya atendida, 24 h. */
const REJECTION_STATUSES: readonly number[] = [400, 404, 409];

/** Desde este código HTTP la respuesta es falla del servidor (5xx). */
const FIRST_SERVER_ERROR_STATUS = 500;

/** Fecha `YYYY-MM-DD` en la hora del centro de México (el formato `en-CA` da justo ese orden). */
const MEXICO_DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' });

/** Milisegundos de un minuto y de una hora, para escribir cuánto queda. */
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Texto de cada respuesta de "¿Qué días abre?" (igual que en la lista de WhatsApp, spec-20). "Otros días" ya no se
 * ofrece, pero sigue en prospectos viejos.
 */
const OPEN_DAYS_LABELS: Readonly<Record<OpenDays, string>> = {
  TODOS_LOS_DIAS: 'Todos los días',
  LUNES_A_SABADO: 'Lunes a sábado',
  LUNES_A_VIERNES: 'Lunes a viernes',
  CASI_TODOS_LOS_DIAS: 'Casi todos los días',
  SOLO_FINES_DE_SEMANA: 'Solo fines de semana',
  NINGUNA: 'Ninguna de estas',
  OTROS_DIAS: 'Otros días'
};

/** Texto de cada marca del expediente. */
const FLAG_LABELS: Readonly<Record<ProspectFlag, string>> = {
  NEGOCIO_MENOS_6_MESES: 'Negocio de menos de 6 meses',
  OTRA_ACTIVIDAD: 'Tiene otro trabajo',
  UBICACION_FUERA_DE_CIUDAD: 'Ubicación fuera de su ciudad',
  FOTO_REPETIDA: 'Foto repetida en otra solicitud'
};

/**
 * El error es "C2 no salió y la solicitud sigue pendiente" (5xx con `code: PROSPECT_NOTIFY_FAILED`). Lee una copia de
 * la respuesta para que, si no lo es, la original siga disponible para el manejo genérico.
 */
async function isNotifyFailed(input: ApiErrorMessageInput): Promise<boolean> {
  if (input.response.status < FIRST_SERVER_ERROR_STATUS) return false;
  // Un 5xx que no es JSON (proxy, caída) no es este caso: se trata como cuerpo vacío.
  const json: unknown = await input.response.clone().json().catch(() => undefined);
  return prospectNotifyFailedSchema.safeParse(json).success;
}

/**
 * "Cita confirmada" con el día. Si el servidor la rechaza (400/404/409), devuelve su mensaje para mostrarlo; si C2 no
 * salió y la solicitud volvió a pendiente, el aviso para reintentar. Otro error → se lanza con el mensaje genérico.
 */
export async function confirmProspectVisit(input: ConfirmVisitRequestInput): Promise<ConfirmVisitOutcome> {
  const response = await postVisitDay({ ...input, action: 'confirm' });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  if (await isNotifyFailed({ response })) return { status: 'rejected', message: VISIT_NOTICE_FAILED_TEXT };
  return readSchemaResponse({ response, schema: visitWithNoticeSchema, invalidMessage: CONFIRM_VISIT_ERROR_MESSAGE });
}

/** Manda el día de la visita a "Cita confirmada" (`confirm`) o a "Reagendar" (`reschedule`, spec-45). */
async function postVisitDay(input: VisitDayPostInput): Promise<Response> {
  return apiFetch({
    path: `/api/prospects/${encodeURIComponent(input.id)}/${input.action}`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visitDate: input.visitDate }),
    token: input.authToken
  });
}

/**
 * "Reagendar" con el día nuevo (spec-45). Si el servidor lo rechaza (día pasado, el mismo día, no existe, la cita ya
 * cambió), devuelve su mensaje para mostrarlo; si no, la solicitud con el día nuevo y cómo le fue al aviso. Otro
 * error → se lanza con el mensaje genérico.
 */
export async function rescheduleProspectVisit(input: ConfirmVisitRequestInput): Promise<ConfirmVisitOutcome> {
  const response = await postVisitDay({ ...input, action: 'reschedule' });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: visitWithNoticeSchema, invalidMessage: RESCHEDULE_VISIT_ERROR_MESSAGE });
}

/** Hoy en México (`YYYY-MM-DD`): el día más temprano que se puede elegir para la visita. */
export function todayInMexico(input: NowDateInput): string {
  return MEXICO_DAY_FORMAT.format(input.now);
}

/** Milisegundos que quedan de las 24 horas desde su último mensaje; 0 si ya pasaron o no se sabe. */
export function remainingWindowMs(input: RemainingWindowInput): number {
  if (!input.lastUserInteractionAt) return 0;
  const deadline = new Date(input.lastUserInteractionAt).getTime() + WHATSAPP_FREE_TEXT_WINDOW_MS;
  return Math.max(0, deadline - input.now.getTime());
}

/** Cuánto queda, en horas y minutos ("Quedan 5 h 12 min para escribirle"). */
export function formatRemaining(input: RemainingMsInput): string {
  const hours = Math.floor(input.remainingMs / HOUR_MS);
  const minutes = Math.floor((input.remainingMs % HOUR_MS) / MINUTE_MS);
  return `Quedan ${hours} h ${minutes} min para escribirle`;
}

/** Texto de los días que abre (el mismo de la lista de WhatsApp), para la ficha del embudo. */
export function openDaysText(input: OpenDaysInput): string {
  return OPEN_DAYS_LABELS[input.openDays];
}

/** Marcas del expediente separadas por coma, o "Sin marcas" (en la ficha del embudo, spec-31). */
export function flagsLabel(input: FlagsLabelInput): string {
  const labels = input.prospect.flags.map((flag) => FLAG_LABELS[flag]);
  return labels.length > 0 ? labels.join(', ') : 'Sin marcas';
}
