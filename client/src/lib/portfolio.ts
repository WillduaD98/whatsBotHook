// Cartera en el panel (spec-18 B1): las llamadas al servidor (la pestaña, "Pago físico", "Actualizar monto",
// "Recordatorio", "Con acuerdo" y el beneficio guardado, spec-50 E2) con la respuesta revisada por su schema, y los
// textos de cada renglón (con el estado de entrega de su último recordatorio, spec-40) y de sus diálogos.
import { portfolioPageSchema, portfolioRowSchema } from '../schemas/portfolio.schema';
import type { ApiOutcome } from '../types/api.types';
import type { PaymentReminderField, PaymentReminderKind } from '../types/paymentReminder.types';
import type {
  AmountTextInput,
  AmountUpdateRequestInput,
  CreditPhoneRequestInput,
  PhysicalPaymentPreviewInput,
  PhysicalPaymentRequestInput,
  PortfolioPageDto,
  PortfolioPageRequestInput,
  PilotoReminderTemplate,
  PortfolioReminderOutcome,
  PortfolioReminderRequestInput,
  PortfolioReminderSendInput,
  PortfolioRowActionInput,
  PortfolioRowInput,
  PortfolioRowOutcome,
  PortfolioTabOption,
  ReminderAgreementRequestInput,
  ReminderBenefitRequestInput,
  ReminderDeliveryStatus,
  ReminderKindName
} from '../types/portfolio.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { shortDateTime, shortWeekDay } from './chatDates';
import { CLIENT_NUMBER_LABEL, CREDIT_NUMBER_LABEL, creditNumberLabel } from './contactName';
import { notDeliveredText } from './message';
import { formatPesos } from './pilotoPanel';
import { PORTFOLIO_REMINDER_NON_WORKING_DAY_MESSAGE, PORTFOLIO_REMINDER_NOT_YET_MESSAGE } from './portfolioReminder';
import { todayInMexico } from './prospect';

/** Las 4 pestañas, en orden (Renovaciones se cruza con las otras, spec-42). */
export const PORTFOLIO_TABS: readonly PortfolioTabOption[] = [
  { tab: 'today', label: 'Vence hoy' },
  { tab: 'late', label: 'Atrasados' },
  { tab: 'current', label: 'Al corriente' },
  { tab: 'renewals', label: 'Renovaciones' }
];

/** Cómo se nombra cada dato del recordatorio en el diálogo ("su nombre", "la CLABE"…). */
const REMINDER_FIELD_WORDS: Readonly<Record<PaymentReminderField, string>> = {
  nombre: 'su nombre',
  fecha: 'la fecha',
  monto: 'el monto',
  clabe: 'la CLABE',
  referencia: 'el número de concepto'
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
 * los datos que lleva (los pone el servidor desde la Cartera; el beneficio de la de 2 días antes es el guardado en el
 * crédito, spec-50 E2).
 */
const PILOTO_REMINDER_NAMES: Readonly<Record<PilotoReminderTemplate, ReminderKindName>> = {
  faltan_dos_dias_pago_racha: {
    label: 'no rompas tu racha (2 días antes)',
    inSentence: 'el aviso "no rompas tu racha" de 2 días antes con su nombre, el monto, su racha y el beneficio guardado'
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

/** Respuesta del servidor cuando WhatsApp no aceptó el recordatorio (spec-40): trae el code y el título de Meta. */
const META_SEND_FAILED_STATUS = 502;

/** Rechazo por datos inválidos: no se mandó nada, la Cartera no cambió y no hace falta recargarla (spec-40). */
const VALIDATION_REJECTION_STATUS = 400;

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
    body: JSON.stringify(input.body),
    token: input.authToken
  });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: portfolioRowSchema, invalidMessage: PORTFOLIO_ACTION_ERROR_MESSAGE });
}

/** "Pago físico": el día y el monto que pagó, sobre el pago que se ve en pantalla. */
export function registerPhysicalPayment(input: PhysicalPaymentRequestInput): Promise<PortfolioRowOutcome> {
  const body = { dueDay: input.dueDay, paidOn: input.paidOn, amount: input.amount };
  return sendRowAction({ ...input, path: 'physical-payment', method: 'POST', body });
}

/** "Actualizar monto": el monto nuevo del pago que se ve en pantalla. */
export function updatePortfolioAmount(input: AmountUpdateRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'amount', method: 'PATCH', body: { dueDay: input.dueDay, amount: input.amount } });
}

/**
 * "Teléfono" (spec-41): el número tal como se escribió; el servidor lo normaliza (52 o 521 + 10 dígitos) y responde el
 * renglón con el teléfono nuevo, o el texto del rechazo (400 si no es válido, 409 si es de otro crédito activo).
 */
export function updateCreditPhone(input: CreditPhoneRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'phone', method: 'PATCH', body: { waId: input.phone.trim() } });
}

/**
 * "Con acuerdo" (spec-50 E2): activarlo o quitarlo; responde el renglón como quedó. Quién lo activó lo pone el
 * servidor desde la sesión.
 */
export function updateReminderAgreement(input: ReminderAgreementRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'agreement', method: 'PUT', body: { on: input.on } });
}

/** El beneficio guardado de la plantilla de 2 días antes (spec-50 E2); responde el renglón como quedó. */
export function updateReminderBenefit(input: ReminderBenefitRequestInput): Promise<PortfolioRowOutcome> {
  return sendRowAction({ ...input, path: 'reminder-benefit', method: 'PUT', body: { benefit: input.benefit } });
}

/**
 * "Recordatorio": el servidor elige la plantilla y la manda (con el beneficio guardado del crédito, spec-50 E2). 204 →
 * enviado; 401 → sesión vencida; rechazo (400/404/409, o 502 si WhatsApp no lo aceptó, spec-40) → su texto, con
 * `reloadList` si no fue de validación.
 */
export async function sendPortfolioReminder(input: PortfolioReminderRequestInput): Promise<PortfolioReminderOutcome> {
  const response = await apiFetch({
    path: `/api/portfolio/${encodeURIComponent(input.numeroCredito)}/reminder`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dueDay: input.dueDay }),
    token: input.authToken
  });
  if (response.status === 204) return { status: 'ok', data: null };
  if (response.status === 401) return { status: 'unauthorized' };
  if (response.status === META_SEND_FAILED_STATUS || REJECTION_STATUSES.includes(response.status)) {
    const reloadList = response.status !== VALIDATION_REJECTION_STATUS;
    return { status: 'rejected', message: await readApiErrorMessage({ response }), reloadList };
  }
  throw new Error(await readApiErrorMessage({ response }));
}

/**
 * "Recordatorio" desde su diálogo: lo manda y, si se rechazó por algo que no es validación (502 de WhatsApp, 409 del
 * piloto, spec-40), avisa con `onRejectedAfterSend` para recargar la Cartera y que la tarjeta muestre
 * "⚠ No entregado"; el diálogo sigue abierto con el texto del rechazo.
 */
export async function sendPortfolioReminderFromDialog(input: PortfolioReminderSendInput): Promise<PortfolioReminderOutcome> {
  const { onRejectedAfterSend, ...request } = input;
  const outcome = await sendPortfolioReminder(request);
  if (outcome.status === 'rejected' && outcome.reloadList) onRejectedAfterSend();
  return outcome;
}

/** El nombre del renglón: el del CSV o, si no trae, su teléfono. */
export function portfolioRowName(input: PortfolioRowInput): string {
  return input.row.creditName || input.row.waId || input.row.numeroCredito;
}

/**
 * Atraso, en días hábiles (spec-50 E4, textos de WD): "Vence hoy", "Vencido el vie 11 dic" (en "Vence hoy" pero su
 * pago ya pasó: fin de semana o festivo sin 1 día hábil de atraso), "1 día hábil", "8 días hábiles", "—" (al
 * corriente) o "Liquidado" (ya cubrió su último pago, spec-42).
 */
export function lateDaysLabel(input: PortfolioRowInput): string {
  const { tab, lateDays, dueDay } = input.row;
  if (tab === 'settled') return 'Liquidado';
  if (tab === 'today') {
    const overdue = dueDay < todayInMexico({ now: new Date() });
    return overdue ? `Vencido el ${shortWeekDay({ day: dueDay })}` : 'Vence hoy';
  }
  if (tab === 'current') return '—';
  return lateDays === 1 ? '1 día hábil' : `${lateDays} días hábiles`;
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

/** Texto de cada estatus de un recordatorio que sí salió (textos aprobados por WD, spec-40). */
const REMINDER_DELIVERY_LABELS: Readonly<Record<Exclude<ReminderDeliveryStatus, 'failed'>, string>> = {
  sent: 'Enviado',
  delivered: 'Entregado',
  read: 'Leído'
};

/**
 * La línea del último recordatorio de la Cartera (spec-40, textos de WD): "Recordatorio · Entregado · 8 dic, 10:42" o
 * "⚠ No entregado · 131026: Message undeliverable · 8 dic, 10:42". Un "failed" sin error de Meta legible queda sin el
 * code. `null` si el crédito no tiene uno.
 */
export function lastReminderLabel(input: PortfolioRowInput): string | null {
  const last = input.row.lastReminder;
  if (!last) return null;
  const when = shortDateTime({ date: last.at });
  if (last.status === 'failed') {
    return `${notDeliveredText({ error: last.error })} · ${when}`;
  }
  return last.status ? `Recordatorio · ${REMINDER_DELIVERY_LABELS[last.status]} · ${when}` : `Recordatorio · ${when}`;
}

/**
 * Lo que se mandará con "Recordatorio", con su nombre claro ("se enviará: aviso de atraso"), o el aviso de que aún no
 * toca o de que hoy no es día hábil (es el texto visible junto al botón deshabilitado, spec-27, spec-50).
 */
export function reminderLabel(input: PortfolioRowInput): string {
  const { reminder } = input.row;
  switch (reminder.kind) {
    case 'DIA_INHABIL':
      return PORTFOLIO_REMINDER_NON_WORKING_DAY_MESSAGE;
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
 * servidor): "Se le enviará por WhatsApp el aviso de atraso con la CLABE y el número de concepto.".
 */
export function reminderDialogText(input: PortfolioRowInput): string {
  const { reminder } = input.row;
  if (reminder.kind === 'DIA_INHABIL') return PORTFOLIO_REMINDER_NON_WORKING_DAY_MESSAGE;
  if (reminder.kind === 'NOT_YET') return PORTFOLIO_REMINDER_NOT_YET_MESSAGE;
  if (reminder.kind === 'PILOTO') return `Se le enviará por WhatsApp ${PILOTO_REMINDER_NAMES[reminder.template].inSentence}.`;
  const words = reminder.fields.map((field) => REMINDER_FIELD_WORDS[field]);
  const list = words.length > 1 ? `${words.slice(0, -1).join(', ')} y ${words[words.length - 1]}` : (words[0] ?? '');
  return `Se le enviará por WhatsApp ${REMINDER_KIND_NAMES[reminder.reminderKind].inSentence}${list ? ` con ${list}` : ''}.`;
}

/** El renglón de contexto de los diálogos: "NumeroCredito 104233 · pago del lun 30 nov". */
export function dialogContext(input: PortfolioRowInput): string {
  return `${creditNumberLabel({ creditNumber: input.row.numeroCredito })} · pago del ${shortWeekDay({ day: input.row.dueDay })}`;
}

/** Etiqueta y placeholder del buscador de la Cartera (spec-56 E1c; aprobado por WD 2026-12-15). */
export const PORTFOLIO_SEARCH_LABEL = `Buscar por nombre, ${CREDIT_NUMBER_LABEL} o ${CLIENT_NUMBER_LABEL}`;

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
