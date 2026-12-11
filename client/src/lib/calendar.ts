// "Días inhábiles" de la Cartera (spec-50 E1): las llamadas al servidor (la lista de un año, agregar un día y quitarlo)
// con la respuesta revisada por su schema, y la etiqueta de cada día de la lista.
import { nonWorkingDaysSchema } from '../schemas/calendar.schema';
import type {
  NonWorkingDayChangeOutcome,
  NonWorkingDayChangeRequestInput,
  NonWorkingDayLabelInput,
  NonWorkingDaySource,
  NonWorkingDaysDto,
  NonWorkingDaysRequestInput
} from '../types/calendar.types';
import type { ApiErrorMessageInput, ApiOutcome } from '../types/api.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';

/** Mensaje si la lista no carga o llega con una forma inesperada. */
export const NON_WORKING_DAYS_LOAD_ERROR_MESSAGE = 'Error al cargar los días inhábiles';

/** Mensaje si agregar o quitar un día falla sin texto del servidor. */
export const NON_WORKING_DAYS_SAVE_ERROR_MESSAGE = 'No se pudo guardar; intenta de nuevo';

/** Respuesta con texto para mostrar: día pasado o día mal escrito (400). */
const REJECTION_STATUSES: readonly number[] = [400];

/** Cómo se nombra en la lista de dónde sale cada día. */
const SOURCE_LABELS: Readonly<Record<NonWorkingDaySource, string>> = {
  LEY: 'Festivo de ley',
  BANCARIO: 'Festivo bancario',
  AGREGADO: 'Agregado'
};

/** La lista de días inhábiles del año pedido (sin año, el de hoy). */
export async function fetchNonWorkingDays(input: NonWorkingDaysRequestInput): Promise<ApiOutcome<NonWorkingDaysDto>> {
  const query = input.year === null ? '' : `?year=${input.year}`;
  const response = await apiFetch({ path: `/api/portfolio/non-working-days${query}`, token: input.authToken });
  return readSchemaResponse({ response, schema: nonWorkingDaysSchema, invalidMessage: NON_WORKING_DAYS_LOAD_ERROR_MESSAGE });
}

/** Lee la respuesta de un cambio: la lista ya cambiada o el texto del rechazo (400). */
async function readChangeResponse(input: ApiErrorMessageInput): Promise<NonWorkingDayChangeOutcome> {
  const { response } = input;
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: nonWorkingDaysSchema, invalidMessage: NON_WORKING_DAYS_SAVE_ERROR_MESSAGE });
}

/** "Agregar día": lo vuelve inhábil; responde la lista de su año. */
export async function addNonWorkingDay(input: NonWorkingDayChangeRequestInput): Promise<NonWorkingDayChangeOutcome> {
  const response = await apiFetch({
    path: '/api/portfolio/non-working-days',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ day: input.day }),
    token: input.authToken
  });
  return readChangeResponse({ response });
}

/** "Quitar": el día vuelve a ser hábil; responde la lista de su año. */
export async function removeNonWorkingDay(input: NonWorkingDayChangeRequestInput): Promise<NonWorkingDayChangeOutcome> {
  const path = `/api/portfolio/non-working-days/${encodeURIComponent(input.day)}`;
  const response = await apiFetch({ path, method: 'DELETE', token: input.authToken });
  return readChangeResponse({ response });
}

/** La etiqueta de un día: su nombre y de dónde sale ("Navidad · Festivo de ley") o solo "Agregado". */
export function nonWorkingDayLabel(input: NonWorkingDayLabelInput): string {
  const source = SOURCE_LABELS[input.item.source];
  return input.item.name ? `${input.item.name} · ${source}` : source;
}
