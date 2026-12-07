// Palabras de campaña en el panel (spec-06 E2): llamadas al servidor (listado, alta, activar/desactivar), validación
// en runtime de sus respuestas (§1, §17) sin `as`, y el formato de la fecha de alta.
import { apiFetch } from './api';
import type { ApiOutcome, FieldKind } from '../types/api.types';
import type {
  CampaignDateInput,
  CampaignKeywordActiveRequestInput,
  CampaignKeywordCreateOutcome,
  CampaignKeywordCreateRequestInput,
  CampaignKeywordDto,
  CampaignKeywordListDto,
  CampaignKeywordListRequestInput
} from '../types/campaign.types';
import { hasFieldTypes, isRecord, readApiErrorMessage, readApiResponse } from './apiResponse';

/** Mensaje si el listado falla o el servidor responde algo con forma inesperada. */
export const CAMPAIGN_KEYWORD_LIST_ERROR_MESSAGE = 'Error al cargar las palabras de campaña';

/** Mensaje si el alta falla o el servidor responde algo con forma inesperada. */
export const CAMPAIGN_KEYWORD_CREATE_ERROR_MESSAGE = 'Error al agregar la palabra de campaña';

/** Mensaje si activar/desactivar falla o el servidor responde algo con forma inesperada. */
export const CAMPAIGN_KEYWORD_UPDATE_ERROR_MESSAGE = 'Error al actualizar la palabra de campaña';

/** Campos de `CampaignKeywordDto` y su tipo. */
const CAMPAIGN_KEYWORD_DTO_FIELDS: Readonly<Record<keyof CampaignKeywordDto, FieldKind>> = {
  id: 'string',
  keyword: 'string',
  active: 'boolean',
  createdAt: 'string',
  prospectCount: 'number'
};

/** Palabra con todos sus campos y tipos. */
export function isCampaignKeywordDto(value: unknown): value is CampaignKeywordDto {
  return isRecord(value) && hasFieldTypes({ value, fields: CAMPAIGN_KEYWORD_DTO_FIELDS });
}

/** Respuesta de `GET /api/campaign-keywords` válida: una lista de palabras con la forma de `CampaignKeywordDto`. */
export function isCampaignKeywordListDto(value: unknown): value is CampaignKeywordListDto {
  return Array.isArray(value) && value.every(isCampaignKeywordDto);
}

/** Pide todo el catálogo de palabras (más recientes primero), cada una con sus prospectos. */
export async function fetchCampaignKeywords(input: CampaignKeywordListRequestInput): Promise<ApiOutcome<CampaignKeywordListDto>> {
  const response = await apiFetch({ path: '/api/campaign-keywords', token: input.authToken });
  return readApiResponse({ response, isValid: isCampaignKeywordListDto, invalidMessage: CAMPAIGN_KEYWORD_LIST_ERROR_MESSAGE });
}

/**
 * Agrega una palabra. Si el servidor la rechaza (400: corta, larga, con espacios o signos, reservada o duplicada),
 * devuelve `rejected` con su mensaje para mostrarlo tal cual en el formulario.
 */
export async function createCampaignKeyword(input: CampaignKeywordCreateRequestInput): Promise<CampaignKeywordCreateOutcome> {
  const response = await apiFetch({
    path: '/api/campaign-keywords',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keyword: input.keyword }),
    token: input.authToken
  });
  if (response.status === 400) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readApiResponse({ response, isValid: isCampaignKeywordDto, invalidMessage: CAMPAIGN_KEYWORD_CREATE_ERROR_MESSAGE });
}

/** Activa o desactiva una palabra (no se borran). */
export async function setCampaignKeywordActive(input: CampaignKeywordActiveRequestInput): Promise<ApiOutcome<CampaignKeywordDto>> {
  const response = await apiFetch({
    path: `/api/campaign-keywords/${encodeURIComponent(input.id)}`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: input.active }),
    token: input.authToken
  });
  return readApiResponse({ response, isValid: isCampaignKeywordDto, invalidMessage: CAMPAIGN_KEYWORD_UPDATE_ERROR_MESSAGE });
}

/** Fecha de alta para la tabla, en formato de México ("02/12/2026"). */
export function formatCampaignDate(input: CampaignDateInput): string {
  return new Date(input.iso).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
