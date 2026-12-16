// Llamadas del panel al servidor de créditos (listado, carga del CSV y su vista previa, spec-56), sus respuestas validadas con Zod
// (schemas/credit.schema.ts; §1, §17: el JSON llega como `unknown` y solo pasa a type si cumple el schema), los
// avisos de los créditos que conservaron su pago (spec-41) o su avance (spec-42) al cargar el CSV, y lo que cambia
// entre "Subir" y "Aplicar" (spec-56 E1b-3: texto del botón, del error y el resumen "Aplicado").
import { apiFetch } from './api';
import { readSchemaResponse } from './apiResponse';
import { CLIENT_NUMBER_LABEL, CREDIT_NUMBER_LABEL } from './contactName';
import { clientNumberPreviewSchema, creditListSchema, creditUploadSummarySchema } from '../schemas/credit.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  AppliedCreditSummary,
  ClientNumberPreview,
  CreditListDto,
  CreditListRequestInput,
  CreditUploadButtonInput,
  CreditUploadModeInput,
  CreditUploadRequestInput,
  CreditUploadSummary,
  CreditUploadSummaryInput
} from '../types/credit.types';

/** Mensaje si la búsqueda falla o el servidor responde algo con forma inesperada. */
export const CREDIT_SEARCH_ERROR_MESSAGE = 'Error al buscar créditos';

/** Etiqueta del buscador de Créditos: busca por los dos números (spec-56 E1c; aprobado por WD 2026-12-15). */
export const CREDIT_SEARCH_LABEL = `${CREDIT_NUMBER_LABEL} o ${CLIENT_NUMBER_LABEL}`;

/** Mensaje si la carga falla o el servidor responde algo con forma inesperada. */
export const CREDIT_UPLOAD_ERROR_MESSAGE = 'Error al subir el CSV de créditos';

/** Lo mismo cuando la carga es "Aplicar", con vista previa (texto aprobado por WD, spec-56 E1b-3). */
export const CREDIT_APPLY_ERROR_MESSAGE = 'Error al aplicar el CSV de créditos';

/** Mensaje de la carga si falla sin texto del servidor (red caída o respuesta con otra forma): "Aplicar" o "Subir". */
export function creditUploadErrorMessage(input: CreditUploadModeInput): string {
  return input.applying ? CREDIT_APPLY_ERROR_MESSAGE : CREDIT_UPLOAD_ERROR_MESSAGE;
}

/** Texto del botón de carga (aprobados por WD, spec-56 E1b-3): "Aplicar" con vista previa del archivo, "Subir" sin ella. */
export function creditUploadButtonLabel(input: CreditUploadButtonInput): string {
  if (input.applying) return input.uploading ? 'Aplicando...' : 'Aplicar';
  return input.uploading ? 'Subiendo...' : 'Subir';
}

/**
 * El resumen de una carga con el formato nuevo (trae `migrados`), para mostrarlo como "Aplicado"; `null` si es del
 * formato viejo (se muestra el resumen de siempre).
 */
export function appliedSummaryOf(input: CreditUploadSummaryInput): AppliedCreditSummary | null {
  const { summary } = input;
  return summary.migrados === undefined ? null : { ...summary, migrados: summary.migrados };
}

/** Pide una página de créditos; con número de crédito, filtra por él (vacío = los últimos cargados). */
export async function fetchCreditList(input: CreditListRequestInput): Promise<ApiOutcome<CreditListDto>> {
  const numeroCredito = input.numeroCredito.trim();
  const params = numeroCredito ? `?numeroCredito=${encodeURIComponent(numeroCredito)}` : '';
  const response = await apiFetch({ path: `/api/credits${params}`, token: input.authToken });
  return readSchemaResponse({ response, schema: creditListSchema, invalidMessage: CREDIT_SEARCH_ERROR_MESSAGE });
}

/**
 * El formulario con el archivo en el campo `file`, el que esperan la carga y la vista previa, y, al Aplicar con vista
 * previa, el campo `confirmaciones` (spec-60).
 */
function csvFormOf(input: CreditUploadRequestInput): FormData {
  const form = new FormData();
  form.append('file', input.file);
  if (input.confirmaciones) form.append('confirmaciones', input.confirmaciones);
  return form;
}

/** Sube el CSV del catálogo (y columnas del piloto, y las confirmaciones si es "Aplicar") y devuelve el resumen. */
export async function uploadCreditsCsv(input: CreditUploadRequestInput): Promise<ApiOutcome<CreditUploadSummary>> {
  const response = await apiFetch({ path: '/api/credits/upload', method: 'POST', body: csvFormOf(input), token: input.authToken });
  return readSchemaResponse({ response, schema: creditUploadSummarySchema, invalidMessage: CREDIT_UPLOAD_ERROR_MESSAGE });
}

/** Mensaje si la vista previa falla o el servidor responde algo con forma inesperada. */
export const CREDIT_PREVIEW_ERROR_MESSAGE = 'Error al revisar el CSV de créditos';

/**
 * Manda el CSV a la vista previa del formato nuevo (spec-56): el servidor dice qué pasaría con cada fila sin guardar
 * nada. El archivo se queda en el navegador para subirlo después.
 */
export async function previewCreditsCsv(input: CreditUploadRequestInput): Promise<ApiOutcome<ClientNumberPreview>> {
  const response = await apiFetch({ path: '/api/credits/upload/preview', method: 'POST', body: csvFormOf(input), token: input.authToken });
  return readSchemaResponse({ response, schema: clientNumberPreviewSchema, invalidMessage: CREDIT_PREVIEW_ERROR_MESSAGE });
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
