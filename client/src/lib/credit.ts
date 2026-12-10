// Llamadas del panel al servidor de créditos (listado y carga del CSV), sus respuestas validadas con Zod
// (schemas/credit.schema.ts; §1, §17: el JSON llega como `unknown` y solo pasa a type si cumple el schema) y los
// avisos de los créditos que conservaron su pago (spec-41) o su avance (spec-42) al cargar el CSV.
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { creditListSchema, creditUploadSummarySchema } from '../schemas/credit.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  CreditListDto,
  CreditListRequestInput,
  CreditUploadRequestInput,
  CreditUploadSummary,
  CreditUploadSummaryInput
} from '../types/credit.types';

/** Mensaje si la búsqueda falla o el servidor responde algo con forma inesperada. */
export const CREDIT_SEARCH_ERROR_MESSAGE = 'Error al buscar créditos';

/** Mensaje si la carga falla o el servidor responde algo con forma inesperada. */
export const CREDIT_UPLOAD_ERROR_MESSAGE = 'Error al subir el CSV de créditos';

/** Pide una página de créditos; con número de crédito, filtra por él (vacío = los últimos cargados). */
export async function fetchCreditList(input: CreditListRequestInput): Promise<ApiOutcome<CreditListDto>> {
  const numeroCredito = input.numeroCredito.trim();
  const params = numeroCredito ? `?numeroCredito=${encodeURIComponent(numeroCredito)}` : '';
  const response = await apiFetch({ path: `/api/credits${params}`, token: input.authToken });
  return readSchemaResponse({ response, schema: creditListSchema, invalidMessage: CREDIT_SEARCH_ERROR_MESSAGE });
}

/** Sube el CSV del catálogo (y columnas del piloto) y devuelve el resumen de la carga. */
export async function uploadCreditsCsv(input: CreditUploadRequestInput): Promise<ApiOutcome<CreditUploadSummary>> {
  const form = new FormData();
  form.append('file', input.file);
  const response = await apiFetch({ path: '/api/credits/upload', method: 'POST', body: form, token: input.authToken });
  return readSchemaResponse({ response, schema: creditUploadSummarySchema, invalidMessage: CREDIT_UPLOAD_ERROR_MESSAGE });
}

/**
 * "{N} créditos con pagos ya cubiertos: se conservó su pago actual" (texto de WD, spec-41): el CSV traía la fecha de un
 * pago que ya estaba cubierto y no se regresó. `null` si ninguno (no se muestra).
 */
export function keptCoveredPaymentsNotice(input: CreditUploadSummaryInput): string | null {
  const count = input.summary.keptCoveredPayments;
  return count > 0 ? `${count} créditos con pagos ya cubiertos: se conservó su pago actual` : null;
}

/**
 * "{N} créditos: el archivo traía menos pagos de los que ya registramos; se dejaron los del sistema" (spec-42, texto
 * del Arquitecto; WD lo puede cambiar): se conservaron sus pagos realizados y su saldo. `null` si ninguno.
 */
export function keptProgressNotice(input: CreditUploadSummaryInput): string | null {
  const count = input.summary.keptProgress;
  return count > 0 ? `${count} créditos: el archivo traía menos pagos de los que ya registramos; se dejaron los del sistema` : null;
}
