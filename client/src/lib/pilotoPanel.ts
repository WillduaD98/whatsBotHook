// Pantalla 🔥 Piloto: llamadas al servidor de las citas de renovación (la lista, spec-08, el cambio de estado de una,
// spec-55 E3a, y el de su fecha, E3c) con la respuesta revisada por su schema, los textos de cada estado y de su
// confirmación, qué hace el selector "Estado" con lo elegido (spec-55 E3b-3) y los formatos de pesos y fechas.
import { renovacionCitaDtoSchema, renovacionCitaListSchema, renovacionCitaWithNoticeSchema } from '../schemas/piloto.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type { DialogSubmitOutcome } from '../types/dialog.types';
import type {
  CitaRescheduleRequestInput,
  CitaStatusChangeRequestInput,
  CitaStatusChoiceAction,
  CitaStatusChoiceInput,
  CitaStatusConfirmInput,
  CitaStatusFilter,
  CitaStatusValueInput,
  CitasRequestInput,
  CitaWithNoticeDto,
  FechaCitaInput,
  MontoInput,
  RenovacionCitaDto,
  RenovacionCitaListDto
} from '../types/piloto.types';
import { readRejectableSchemaResponse, readSchemaResponse } from './apiResponse';
import { CITA_STATUS_OPTIONS } from './citaStatus';
import { pesosText } from './money';
import { RESCHEDULE_VISIT_ERROR_MESSAGE } from './prospect';

/** El valor elegido en el filtro como estado de cita (o "" para todas); uno desconocido → "" (todas). */
export function toCitaStatusFilter(input: CitaStatusValueInput): CitaStatusFilter {
  return CITA_STATUS_OPTIONS.find((option) => option.value === input.value)?.value ?? '';
}

/** Monto en pesos con centavos ("$1,250.00"); el formato vive en lib/money.ts (spec-46). */
export function formatPesos(input: MontoInput): string {
  return pesosText({ amount: input.monto, withCents: true });
}

/**
 * "2026-10-30" → "vie 30 oct 2026", o "vie 30 oct" con `withYear: false` (spec-55 E3b-3); a mediodía para que la zona
 * horaria no cambie el día. Sin fecha → "—".
 */
export function formatFechaCita(input: FechaCitaInput): string {
  if (!input.date) return '—';
  const year = input.withYear === false ? undefined : 'numeric';
  return new Date(`${input.date}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year });
}

/** Lo que hace "Renovado" al cliente (aprobado por WD): en su confirmación y en la nota de "Capturar crédito nuevo". */
export const RENEWED_EFFECT_TEXT = 'Sube un nivel y una renovación a este cliente.';

/** Textos del cambio de estado de una cita ("Aceptar" incluido; aprobados por WD, spec-55 E3a). */
export const CITA_STATUS_CHANGE_TEXTS = {
  confirmRenewed: `¿Marcar como Renovado? ${RENEWED_EFFECT_TEXT}`,
  confirmUnrenew: 'Esto le quita el nivel y la renovación que se le sumaron.',
  accept: 'Aceptar',
  cancel: 'Cancelar'
} as const;

/** Mensaje si el cambio falla sin texto del servidor o la respuesta llega con otra forma (aprobado por WD, spec-55 E3a). */
export const CITA_STATUS_SAVE_ERROR_MESSAGE = 'Error al guardar el estado de la cita';

/**
 * Qué confirmar antes de guardar el estado elegido: al entrar a "Renovado" o al salir de él (mueven nivel y
 * renovaciones del cliente); `null` = se guarda sin preguntar.
 */
export function citaStatusConfirmText(input: CitaStatusConfirmInput): string | null {
  if (input.from === input.to) return null;
  if (input.to === 'renovado') return CITA_STATUS_CHANGE_TEXTS.confirmRenewed;
  if (input.from === 'renovado') return CITA_STATUS_CHANGE_TEXTS.confirmUnrenew;
  return null;
}

/**
 * Qué hace el selector "Estado" con lo elegido: el mismo estado → nada; la primera vez a "Renovado" (sin crédito
 * capturado) → "Capturar crédito nuevo" (spec-55 E3b-3); si hay que confirmar (`citaStatusConfirmText`) → confirmar;
 * si no → guardar. Volver a "Renovado" con el crédito ya capturado pide la confirmación de siempre.
 */
export function citaStatusChoiceAction(input: CitaStatusChoiceInput): CitaStatusChoiceAction {
  const { cita, chosen } = input;
  if (chosen === cita.status) return 'none';
  if (chosen === 'renovado' && !cita.capturedCreditNumber) return 'capture';
  return citaStatusConfirmText({ from: cita.status, to: chosen }) ? 'confirm' : 'save';
}

/** Guarda el estado nuevo de una cita y regresa la cita como quedó. */
export async function changeCitaStatus(input: CitaStatusChangeRequestInput): Promise<ApiOutcome<RenovacionCitaDto>> {
  const response = await apiFetch({
    path: `/api/piloto/citas/${encodeURIComponent(input.id)}/status`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: input.status }),
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: renovacionCitaDtoSchema, invalidMessage: CITA_STATUS_SAVE_ERROR_MESSAGE });
}

/**
 * "Reagendar" una cita con su día nuevo (spec-55 E3c). Si el servidor lo rechaza (día pasado, el mismo día, no existe,
 * cerrada, ya cambió), devuelve su texto para mostrarlo; si no, la cita como quedó y cómo le fue al aviso.
 */
export async function rescheduleCita(input: CitaRescheduleRequestInput): Promise<DialogSubmitOutcome<CitaWithNoticeDto>> {
  const response = await apiFetch({
    path: `/api/piloto/citas/${encodeURIComponent(input.id)}/date`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ day: input.day }),
    token: input.authToken
  });
  return readRejectableSchemaResponse({ response, schema: renovacionCitaWithNoticeSchema, invalidMessage: RESCHEDULE_VISIT_ERROR_MESSAGE });
}

/** Pide las citas con ese estado ("" = todas). */
export async function fetchCitas(input: CitasRequestInput): Promise<ApiOutcome<RenovacionCitaListDto>> {
  const params = input.status ? `?status=${encodeURIComponent(input.status)}` : '';
  const response = await apiFetch({ path: `/api/piloto/citas${params}`, token: input.authToken });
  return readSchemaResponse({ response, schema: renovacionCitaListSchema, invalidMessage: 'Error al cargar las citas' });
}
