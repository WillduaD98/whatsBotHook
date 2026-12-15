// "Capturar crédito nuevo" al marcar una cita como "Renovado" (spec-55 E3b-3): los textos aprobados por WD, los plazos,
// lo escrito al abrir, sus revisiones (los dos NumeroCredito, términos completos) y las llamadas al servidor (la
// cotización de la cuota y el primer pago, y guardar). Las reglas de negocio (NumeroCredito libre y válido, lunes a
// viernes, monto y plazo del cliente) las decide el servidor; aquí solo se muestra su texto.
import { renewalQuoteSchema, renovacionCitaDtoSchema } from '../schemas/piloto.schema';
import { apiFetch } from './api';
import { readRejectableSchemaResponse, readSchemaResponse } from './apiResponse';
import { CREDIT_NUMBER_LABEL } from './contactName';
import { CITA_STATUS_SAVE_ERROR_MESSAGE, RENEWED_EFFECT_TEXT, formatFechaCita, formatPesos } from './pilotoPanel';
import { readAmountText } from './portfolio';
import type { ApiOutcome } from '../types/api.types';
import type { DialogSubmitOutcome } from '../types/dialog.types';
import type {
  RenewalCapture,
  RenewalCaptureForm,
  RenewalCaptureFormInput,
  RenewalCaptureRequestInput,
  RenewalFormStartInput,
  RenewalQuoteDto,
  RenewalQuoteDtoInput,
  RenewalQuoteLines,
  RenewalQuoteRequestInput,
  RenewalTerms,
  RenewalTermWeeks,
  RenewalTermWeeksInput,
  RenovacionCitaDto
} from '../types/piloto.types';

/** Textos del formulario (aprobados por WD, spec-55 E3b, literal). "Cancelar" lo pone `DialogActions`. */
export const RENEWAL_CAPTURE_TEXTS = {
  title: 'Capturar crédito nuevo',
  note: RENEWED_EFFECT_TEXT,
  creditNumber: `${CREDIT_NUMBER_LABEL} nuevo`,
  creditNumberConfirmation: `Confirma el ${CREDIT_NUMBER_LABEL}`,
  disbursementDay: 'Fecha de desembolso',
  amount: 'Monto',
  termWeeks: 'Plazo (semanas)',
  submit: 'Guardar y marcar Renovado',
  mismatch: `Los dos ${CREDIT_NUMBER_LABEL} no coinciden`
} as const;

/**
 * La cotización falla sin texto del servidor (red caída o una respuesta con otra forma); aprobado por WD 2026-12-15.
 * Un rechazo del servidor (400, 409, 429) se muestra con su propio texto.
 */
export const RENEWAL_QUOTE_ERROR_MESSAGE = 'No se pudo calcular la cuota semanal ni el primer pago. Intenta de nuevo.';

/** Plazos que se pueden elegir (semanas). Espejo de `PLAZOS_SEMANAS` del servidor: si cambian allá, se cambian aquí. */
export const RENEWAL_TERM_WEEKS = [4, 8, 12, 16] as const;

/** El plazo como uno de `RENEWAL_TERM_WEEKS`; uno que no está en la lista → el primero (el servidor revisa el del cliente). */
export function toRenewalTermWeeks(input: RenewalTermWeeksInput): RenewalTermWeeks {
  return RENEWAL_TERM_WEEKS.find((weeks) => weeks === input.weeks) ?? RENEWAL_TERM_WEEKS[0];
}

/** Lo escrito al abrir: sin NumeroCredito, desembolso hoy, y el monto y el plazo de la cita. */
export function initialRenewalForm(input: RenewalFormStartInput): RenewalCaptureForm {
  const { cita, today } = input;
  return {
    creditNumber: '',
    creditNumberConfirmation: '',
    disbursementDay: today,
    amount: String(cita.monto),
    termWeeks: toRenewalTermWeeks({ weeks: cita.plazoSemanas })
  };
}

/** Monto mayor a cero, plazo y desembolso: lo que se puede cotizar; `null` si falta algo. */
export function renewalTermsOf(input: RenewalCaptureFormInput): RenewalTerms | null {
  const { form } = input;
  const amount = readAmountText({ text: form.amount });
  if (!(amount > 0) || !Number.isFinite(amount) || !form.disbursementDay) return null;
  return { amount, termWeeks: form.termWeeks, disbursementDay: form.disbursementDay };
}

/** "Los dos NumeroCredito no coinciden" en cuanto se escribe la confirmación y es otra; `null` si coinciden o aún no. */
export function creditNumberMismatchText(input: RenewalCaptureFormInput): string | null {
  const { creditNumber, creditNumberConfirmation } = input.form;
  if (!creditNumberConfirmation.trim()) return null;
  return creditNumber.trim() === creditNumberConfirmation.trim() ? null : RENEWAL_CAPTURE_TEXTS.mismatch;
}

/** Lo que se guarda: los términos y el NumeroCredito escrito igual dos veces; `null` si todavía no se puede guardar. */
export function renewalCaptureOf(input: RenewalCaptureFormInput): RenewalCapture | null {
  const terms = renewalTermsOf(input);
  const creditNumber = input.form.creditNumber.trim();
  if (!terms || !creditNumber || creditNumber !== input.form.creditNumberConfirmation.trim()) return null;
  return { ...terms, creditNumber };
}

/** "Cuota semanal: $X" y "Primer pago: {día abreviado} {día} {mes abreviado}" (textos aprobados por WD). */
export function renewalQuoteLines(input: RenewalQuoteDtoInput): RenewalQuoteLines {
  const { quote } = input;
  return {
    weeklyPayment: `Cuota semanal: ${formatPesos({ monto: quote.weeklyPayment })}`,
    firstPayment: `Primer pago: ${formatFechaCita({ date: quote.firstPaymentDay, withYear: false })}`
  };
}

/** Pide al servidor la cuota y el primer pago de los términos; un rechazo (400, 404, 429) se lanza con su texto. */
export async function fetchRenewalQuote(input: RenewalQuoteRequestInput): Promise<ApiOutcome<RenewalQuoteDto>> {
  const { terms } = input;
  const query = new URLSearchParams({
    amount: String(terms.amount),
    termWeeks: String(terms.termWeeks),
    disbursementDay: terms.disbursementDay
  });
  const response = await apiFetch({
    path: `/api/piloto/citas/${encodeURIComponent(input.id)}/renewal-quote?${query.toString()}`,
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: renewalQuoteSchema, invalidMessage: RENEWAL_QUOTE_ERROR_MESSAGE });
}

/**
 * Marca la cita como "Renovado" con el crédito nuevo capturado. Si el servidor lo rechaza (NumeroCredito inválido o ya
 * existe, fin de semana, monto o plazo fuera del cliente), devuelve su texto para mostrarlo; si no, la cita como quedó.
 */
export async function captureCitaRenewal(input: RenewalCaptureRequestInput): Promise<DialogSubmitOutcome<RenovacionCitaDto>> {
  const status: RenovacionCitaDto['status'] = 'renovado';
  const response = await apiFetch({
    path: `/api/piloto/citas/${encodeURIComponent(input.id)}/status`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, capture: input.capture }),
    token: input.authToken
  });
  return readRejectableSchemaResponse({ response, schema: renovacionCitaDtoSchema, invalidMessage: CITA_STATUS_SAVE_ERROR_MESSAGE });
}
