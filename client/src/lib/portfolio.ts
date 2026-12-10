// Cartera en el panel (spec-18 B1): las llamadas al servidor (la pestaña, "Pago físico", "Actualizar monto" y
// "Recordatorio") con la respuesta revisada por su schema, y los textos de cada renglón y de sus diálogos.
import { portfolioPageSchema, portfolioRowSchema } from '../schemas/portfolio.schema';
import type { ApiOutcome } from '../types/api.types';
import type { PaymentReminderField, PaymentReminderKind } from '../types/paymentReminder.types';
import type {
  AmountTextInput,
  AmountUpdateRequestInput,
  PhysicalPaymentPreviewInput,
  PhysicalPaymentRequestInput,
  PortfolioPageDto,
  PortfolioPageRequestInput,
  PilotoReminderTemplate,
  PortfolioReminderOutcome,
  PortfolioReminderRequestInput,
  PortfolioRowActionInput,
  PortfolioRowInput,
  PortfolioRowOutcome,
  PortfolioTabOption,
  ReminderKindName
} from '../types/portfolio.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { shortWeekDay } from './chatDates';
import { formatPesos } from './pilotoPanel';
import { PORTFOLIO_REMINDER_NOT_YET_MESSAGE } from './portfolioReminder';

/** Las 3 pestañas, en orden. */
export const PORTFOLIO_TABS: readonly PortfolioTabOption[] = [
  { tab: 'today', label: 'Vence hoy' },
  { tab: 'late', label: 'Atrasados' },
  { tab: 'current', label: 'Al corriente' }
];

/** Cómo se nombra cada dato del recordatorio en el diálogo ("su nombre", "la CLABE"…). */
const REMINDER_FIELD_WORDS: Readonly<Record<PaymentReminderField, string>> = {
  nombre: 'su nombre',
  fecha: 'la fecha',
  monto: 'el monto',
  clabe: 'la CLABE',
  referencia: 'la referencia'
};

/**
 * Nombre claro de cada plantilla del recordatorio (aprobado por WD, spec-18 "Textos aprobados"): el de "se enviará:" y
 * cómo se dice dentro de la frase del diálogo. El nombre técnico nunca se muestra; solo lo usa el servidor al mandar.
 */
const REMINDER_KIND_NAMES: Readonly<Record<PaymentReminderKind, ReminderKindName>> = {
  antes: { label: 'recordatorio de pago', inSentence: 'el recordatorio de pago' },
  hoy: { label: 'aviso de hoy', inSentence: 'el aviso de hoy' },
  atraso: { label: 'aviso de atraso', inSentence: 'el aviso de atraso' },
  atraso2: { label: 'regulariza tu pago', inSentence: 'el mensaje "regulariza tu pago"' },
  atrasolargo: { label: 'aviso de cobranza', inSentence: 'el aviso de cobranza' }
};

/**
 * Nombre claro de cada plantilla del piloto del recordatorio (spec-27): el de "se enviará:" y la frase del diálogo con
 * los datos que lleva (los pone el servidor desde la Cartera; el operador solo elige el beneficio de la de 2 días antes).
 */
const PILOTO_REMINDER_NAMES: Readonly<Record<PilotoReminderTemplate, ReminderKindName>> = {
  faltan_dos_dias_pago_racha: {
    label: 'no rompas tu racha (2 días antes)',
    inSentence: 'el aviso "no rompas tu racha" de 2 días antes con su nombre, el monto, su racha y el beneficio que elijas'
  },
  streak_alert: { label: 'aviso de mañana con su racha', inSentence: 'el aviso de mañana con su nombre, el monto, la fecha y su racha' },
  due_date_action: { label: 'aviso de hoy con su racha', inSentence: 'el aviso de hoy con su nombre, el monto, la fecha y su racha' }
};

/** Mensaje si la cartera no carga o llega con una forma inesperada. */
export const PORTFOLIO_LOAD_ERROR_MESSAGE = 'Error al cargar la cartera';

/** Mensaje si una acción falla sin texto del servidor. */
export const PORTFOLIO_ACTION_ERROR_MESSAGE = 'No se pudo guardar; intenta de nuevo';

/** Respuestas del servidor que traen un texto para mostrar tal cual: datos inválidos, sin cartera, el pago cambió. */
const REJECTION_STATUSES: readonly number[] = [400, 404, 409];

/** Pide una pestaña de la Cartera (con su página, la búsqueda y, si se pidió, solo los que tienen comprobantes por revisar). */
export async function fetchPortfolio(input: PortfolioPageRequestInput): Promise<ApiOutcome<PortfolioPageDto>> {
  const params = new URLSearchParams({ tab: input.tab, page: String(input.page), q: input.q });
  if (input.withProofs) params.set('withProofs', 'true');
  const response = await apiFetch({ path: `/api/portfolio?${params.toString()}`, token: input.authToken });
  return readSchemaResponse({ response, schema: portfolioPageSchema, invalidMessage: PORTFOLIO_LOAD_ERROR_MESSAGE });
}

/** Manda una acción de un renglón con su cuerpo y lee el renglón como quedó (o el texto del rechazo). */
async function sendRowAction(input: PortfolioRowActionInput): Promise<PortfolioRowOutcome> {
  const response = await apiFetch({
    path: `/api/portfolio/${encodeURIComponent(input.numeroCredito)}/${input.path}`,
    method: input.method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dueDay: input.dueDay, ...input.body }),
    token: input.authToken
  });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: portfolioRowSchema, invalidMessage: PORTFOLIO_ACTION_ERROR_MESSAGE });
}

/** "Pago físico": el día y el monto que pagó, sobre el pago que se ve en pantalla. */
export function registerPhysicalPayment(input: PhysicalPaymentRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'physical-payment', method: 'POST', body: { paidOn: input.paidOn, amount: input.amount } });
}

/** "Actualizar monto": el monto nuevo del pago que se ve en pantalla. */
export function updatePortfolioAmount(input: AmountUpdateRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'amount', method: 'PATCH', body: { amount: input.amount } });
}

/** "Recordatorio": el servidor elige la plantilla y la manda (con el beneficio, si se eligió). 204 → enviado; 401 → sesión vencida; rechazo → su texto. */
export async function sendPortfolioReminder(input: PortfolioReminderRequestInput): Promise<PortfolioReminderOutcome> {
  const response = await apiFetch({
    path: `/api/portfolio/${encodeURIComponent(input.numeroCredito)}/reminder`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dueDay: input.dueDay, ...(input.benefit && { benefit: input.benefit }) }),
    token: input.authToken
  });
  if (response.status === 204) return { status: 'ok', data: null };
  if (response.status === 401) return { status: 'unauthorized' };
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  throw new Error(await readApiErrorMessage({ response }));
}

/** El nombre del renglón: el del CSV o, si no trae, su teléfono. */
export function portfolioRowName(input: PortfolioRowInput): string {
  return input.row.creditName || input.row.waId || input.row.numeroCredito;
}

/** Atraso: "Vence hoy", "1 día", "8 días" o "—" (al corriente). */
export function lateDaysLabel(input: PortfolioRowInput): string {
  const { tab, lateDays } = input.row;
  if (tab === 'today') return 'Vence hoy';
  if (tab === 'current') return '—';
  return lateDays === 1 ? '1 día' : `${lateDays} días`;
}

/** Lo aplicado al pago: "Sin comprobante", "1 validado · $600.00" y, si hubo, "Pago físico · $X". */
export function proofLabel(input: PortfolioRowInput): string {
  const { proofCount, proofTotal, physicalTotal } = input.row;
  const parts = proofCount > 0 ? [`${proofCount} ${proofCount === 1 ? 'validado' : 'validados'} · ${formatPesos({ monto: proofTotal })}`] : [];
  if (physicalTotal > 0) parts.push(`Pago físico · ${formatPesos({ monto: physicalTotal })}`);
  return parts.length > 0 ? parts.join(' · ') : 'Sin comprobante';
}

/** Lo que falta del pago, o `null` si todavía no se aplica nada. */
export function pendingLabel(input: PortfolioRowInput): string | null {
  return input.row.appliedTotal > 0 ? `Pendiente: ${formatPesos({ monto: input.row.pending })}` : null;
}

/**
 * Aviso de un comprobante rechazado después de que su pago ya se cerró (texto aprobado por WD, spec-18): "⚠
 * Comprobante rechazado · faltan $600.00 del pago del lun 7 dic", o `null` si no falta nada.
 */
export function shortfallLabel(input: PortfolioRowInput): string | null {
  const { shortfall } = input.row;
  if (!shortfall) return null;
  return `⚠ Comprobante rechazado · faltan ${formatPesos({ monto: shortfall.amount })} del pago del ${shortWeekDay({ day: shortfall.dueDay })}`;
}

/**
 * Lo que se mandará con "Recordatorio", con su nombre claro ("se enviará: aviso de atraso"), o el aviso de que aún no
 * toca (es el texto visible junto al botón deshabilitado, spec-27).
 */
export function reminderLabel(input: PortfolioRowInput): string {
  const { reminder } = input.row;
  switch (reminder.kind) {
    case 'NOT_YET':
      return PORTFOLIO_REMINDER_NOT_YET_MESSAGE;
    case 'PILOTO':
      return `se enviará: ${PILOTO_REMINDER_NAMES[reminder.template].label}`;
    case 'GENERIC':
      return `se enviará: ${REMINDER_KIND_NAMES[reminder.reminderKind].label}`;
  }
}

/**
 * Qué se le manda con "Recordatorio", con su nombre claro y solo los datos de la plantilla elegida (vienen del
 * servidor): "Se le enviará por WhatsApp el aviso de atraso con la CLABE y la referencia.".
 */
export function reminderDialogText(input: PortfolioRowInput): string {
  const { reminder } = input.row;
  if (reminder.kind === 'NOT_YET') return PORTFOLIO_REMINDER_NOT_YET_MESSAGE;
  if (reminder.kind === 'PILOTO') return `Se le enviará por WhatsApp ${PILOTO_REMINDER_NAMES[reminder.template].inSentence}.`;
  const words = reminder.fields.map((field) => REMINDER_FIELD_WORDS[field]);
  const list = words.length > 1 ? `${words.slice(0, -1).join(', ')} y ${words[words.length - 1]}` : (words[0] ?? '');
  return `Se le enviará por WhatsApp ${REMINDER_KIND_NAMES[reminder.reminderKind].inSentence}${list ? ` con ${list}` : ''}.`;
}

/** El renglón de contexto de los diálogos: "Crédito 104233 · pago del lun 30 nov". */
export function dialogContext(input: PortfolioRowInput): string {
  return `Crédito ${input.row.numeroCredito} · pago del ${shortWeekDay({ day: input.row.dueDay })}`;
}

/** El monto escrito en un diálogo como número; `NaN` si no es un número. */
export function readAmountText(input: AmountTextInput): number {
  return input.text.trim() === '' ? Number.NaN : Number(input.text);
}

/**
 * Lo que pasará con "Registrar pago": queda cubierto (y cuál sigue) o cuánto quedará pendiente. Como en el servidor,
 * el pago físico cubre primero el faltante de un pago ya cerrado (si hay) y lo demás va al pago que toca.
 */
export function physicalPaymentPreview(input: PhysicalPaymentPreviewInput): string | null {
  const { row, amount } = input;
  if (!(amount > 0)) return null;
  const toCurrent = Math.max(0, amount - (row.shortfall?.amount ?? 0));
  if (toCurrent >= row.pending) {
    return `Con esto el pago queda cubierto y el siguiente será el ${shortWeekDay({ day: row.nextDueDay })} por ${formatPesos({ monto: row.originalAmount })}.`;
  }
  return `Quedará pendiente ${formatPesos({ monto: row.pending - toCurrent })}.`;
}
