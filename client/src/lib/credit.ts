// Llamadas del panel al servidor de créditos (listado y carga del CSV) y validación en runtime de sus respuestas
// (§1, §17): el JSON llega como `unknown` y solo pasa a type si tiene la forma esperada, sin `as`.
import { apiFetch } from './api';
import type { ApiOutcome, FieldKind } from '../types/api.types';
import type {
  CreditDto,
  CreditListDto,
  CreditListRequestInput,
  CreditLoadSummary,
  CreditUploadError,
  CreditUploadRequestInput,
  CreditUploadSummary
} from '../types/credit.types';
import { hasFieldTypes, hasListPageShape, isRecord, readApiResponse } from './apiResponse';

/** Mensaje si la búsqueda falla o el servidor responde algo con forma inesperada. */
export const CREDIT_SEARCH_ERROR_MESSAGE = 'Error al buscar créditos';

/** Mensaje si la carga falla o el servidor responde algo con forma inesperada. */
export const CREDIT_UPLOAD_ERROR_MESSAGE = 'Error al subir el CSV de créditos';

/** Campos de `CreditDto` y su tipo. */
const CREDIT_DTO_FIELDS: Readonly<Record<keyof CreditDto, FieldKind>> = {
  id: 'string',
  numeroCredito: 'string',
  nombre: 'string',
  clabe: 'string',
  referencia: 'string',
  activo: 'boolean'
};

/** Campos de `CreditUploadError` y su tipo. */
const CREDIT_UPLOAD_ERROR_FIELDS: Readonly<Record<keyof CreditUploadError, FieldKind>> = {
  fila: 'number',
  motivo: 'string'
};

/** Conteos de `CreditLoadSummary` (los `errores` se revisan aparte). */
const CREDIT_LOAD_COUNT_FIELDS: Readonly<Record<'recibidos' | 'insertados' | 'actualizados' | 'omitidos', FieldKind>> = {
  recibidos: 'number',
  insertados: 'number',
  actualizados: 'number',
  omitidos: 'number'
};

/** Crédito del listado con todos sus campos y tipos. */
function isCreditDto(value: unknown): value is CreditDto {
  return isRecord(value) && hasFieldTypes({ value, fields: CREDIT_DTO_FIELDS });
}

/** Fila omitida de una carga, con su número de fila y motivo. */
function isCreditUploadError(value: unknown): value is CreditUploadError {
  return isRecord(value) && hasFieldTypes({ value, fields: CREDIT_UPLOAD_ERROR_FIELDS });
}

/** Resumen de una carga: los cuatro conteos y la lista de filas omitidas. */
function isCreditLoadSummary(value: unknown): value is CreditLoadSummary {
  if (!isRecord(value) || !hasFieldTypes({ value, fields: CREDIT_LOAD_COUNT_FIELDS })) return false;
  return Array.isArray(value.errores) && value.errores.every(isCreditUploadError);
}

/** Respuesta de `GET /api/credits` válida: página numérica y cada crédito con la forma de `CreditDto`. */
export function isCreditListDto(value: unknown): value is CreditListDto {
  return isRecord(value) && hasListPageShape({ value, isItem: isCreditDto });
}

/** Respuesta de `POST /api/credits/upload` válida: el resumen del catálogo y el del piloto. */
export function isCreditUploadSummary(value: unknown): value is CreditUploadSummary {
  return isRecord(value) && isCreditLoadSummary(value.piloto) && isCreditLoadSummary(value);
}

/** Pide una página de créditos; con número de crédito, filtra por él (vacío = los últimos cargados). */
export async function fetchCreditList(input: CreditListRequestInput): Promise<ApiOutcome<CreditListDto>> {
  const numeroCredito = input.numeroCredito.trim();
  const params = numeroCredito ? `?numeroCredito=${encodeURIComponent(numeroCredito)}` : '';
  const response = await apiFetch({ path: `/api/credits${params}`, token: input.authToken });
  return readApiResponse({ response, isValid: isCreditListDto, invalidMessage: CREDIT_SEARCH_ERROR_MESSAGE });
}

/** Sube el CSV del catálogo (y columnas del piloto) y devuelve el resumen de la carga. */
export async function uploadCreditsCsv(input: CreditUploadRequestInput): Promise<ApiOutcome<CreditUploadSummary>> {
  const form = new FormData();
  form.append('file', input.file);
  const response = await apiFetch({ path: '/api/credits/upload', method: 'POST', body: form, token: input.authToken });
  return readApiResponse({ response, isValid: isCreditUploadSummary, invalidMessage: CREDIT_UPLOAD_ERROR_MESSAGE });
}
