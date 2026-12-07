// Cobertura configurable en el panel (spec-10): llamadas al servidor con la respuesta revisada por su schema, y lo que
// la pantalla muestra de cada tipo de zona (color y texto) y dónde arranca el mapa.
import {
  coverageChangeListSchema,
  coverageCircleDtoSchema,
  coverageCityDtoSchema,
  coverageKindSchema,
  coverageStateDtoSchema,
  coverageTreeSchema
} from '../schemas/coverage.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type {
  CircleDraft,
  CircleDraftBodyInput,
  CoverageAreaUpdateRequestInput,
  CoverageCircleBody,
  CoverageChangeListDto,
  CoverageCircleCreateRequestInput,
  CoverageCircleDto,
  CoverageCircleUpdateRequestInput,
  CoverageCityCreateRequestInput,
  CoverageCityDto,
  CoverageKind,
  CoverageKindInput,
  CoverageKindStyle,
  CoverageRequestInput,
  CoverageStateCreateRequestInput,
  CoverageStateDto,
  CoverageTreeDto,
  CoverageWriteInput,
  GeoPoint
} from '../types/coverage.types';
import { readSchemaResponse } from './apiResponse';

/** Mensaje si el servidor responde algo con forma inesperada. */
const COVERAGE_RESPONSE_ERROR = 'Error al leer la cobertura';

/** Color y texto de cada tipo de zona (verde con cobertura, amarillo revisar, rojo sin cobertura). */
const KIND_STYLES: Readonly<Record<CoverageKind, CoverageKindStyle>> = {
  CON_COBERTURA: { color: '#2e7d32', label: 'Con cobertura' },
  REVISAR_ASESOR: { color: '#f9a825', label: 'Revisar por asesor' },
  SIN_COBERTURA: { color: '#c62828', label: 'Sin cobertura' }
};

/** Tipos de zona en el orden del selector (los del schema, sin repetir la lista). */
export const COVERAGE_KIND_OPTIONS: readonly CoverageKind[] = coverageKindSchema.options;

/** Dónde arranca el mapa si la ciudad aún no tiene zonas (centro de México). */
export const MEXICO_CENTER: GeoPoint = { lat: 23.6345, lng: -102.5528 };

/** Acercamiento del mapa para todo México y para una ciudad. */
export const MAP_ZOOM = { country: 5, city: 12, place: 15 } as const;

/** Radio con que empieza una zona nueva (el equipo lo ajusta arrastrando). */
export const NEW_CIRCLE_RADIUS_METERS = 800;

/** Zona nueva: sin centro hasta el primer clic en el mapa, con cobertura y el radio inicial. */
export const NEW_CIRCLE_DRAFT: CircleDraft = { name: '', kind: 'CON_COBERTURA', center: null, radiusMeters: NEW_CIRCLE_RADIUS_METERS };

/**
 * Lo que se manda al servidor de la zona en edición, o `null` si todavía no tiene centro. Solo datos nuestros: el
 * centro y el radio que puso el equipo, el nombre, el tipo y el `place_id` (WD, decisión 3).
 */
export function toCircleBody(input: CircleDraftBodyInput): CoverageCircleBody | null {
  const { name, kind, center, radiusMeters, googlePlaceId } = input.draft;
  if (!center) return null;
  return { name: name.trim(), kind, center, radiusMeters: Math.round(radiusMeters), ...(googlePlaceId ? { googlePlaceId } : {}) };
}

/** Color y texto del tipo de zona. */
export function kindStyle(input: CoverageKindInput): CoverageKindStyle {
  return KIND_STYLES[input.kind];
}

/** Pide el árbol estados → ciudades → zonas. */
export async function fetchCoverageTree(input: CoverageRequestInput): Promise<ApiOutcome<CoverageTreeDto>> {
  const response = await apiFetch({ path: '/api/coverage', token: input.authToken });
  return readSchemaResponse({ response, schema: coverageTreeSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Pide los últimos cambios. */
export async function fetchCoverageChanges(input: CoverageRequestInput): Promise<ApiOutcome<CoverageChangeListDto>> {
  const response = await apiFetch({ path: '/api/coverage/changes', token: input.authToken });
  return readSchemaResponse({ response, schema: coverageChangeListSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Manda una escritura (POST/PATCH con JSON) y devuelve la respuesta sin leer. */
function sendCoverageWrite(input: CoverageWriteInput): Promise<Response> {
  return apiFetch({
    path: input.path,
    method: input.method,
    token: input.authToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.body)
  });
}

/** Alta de un estado. */
export async function createCoverageState(input: CoverageStateCreateRequestInput): Promise<ApiOutcome<CoverageStateDto>> {
  const response = await sendCoverageWrite({ ...input, method: 'POST', path: '/api/coverage/states', body: { name: input.name } });
  return readSchemaResponse({ response, schema: coverageStateDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Cambio de un estado (nombre y/o activo). */
export async function updateCoverageState(input: CoverageAreaUpdateRequestInput): Promise<ApiOutcome<CoverageStateDto>> {
  const response = await sendCoverageWrite({ ...input, method: 'PATCH', path: `/api/coverage/states/${input.id}`, body: input.patch });
  return readSchemaResponse({ response, schema: coverageStateDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Alta de una ciudad en su estado. */
export async function createCoverageCity(input: CoverageCityCreateRequestInput): Promise<ApiOutcome<CoverageCityDto>> {
  const path = `/api/coverage/states/${input.stateId}/cities`;
  const response = await sendCoverageWrite({ ...input, method: 'POST', path, body: { name: input.name } });
  return readSchemaResponse({ response, schema: coverageCityDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Cambio de una ciudad (nombre y/o activo). */
export async function updateCoverageCity(input: CoverageAreaUpdateRequestInput): Promise<ApiOutcome<CoverageCityDto>> {
  const response = await sendCoverageWrite({ ...input, method: 'PATCH', path: `/api/coverage/cities/${input.id}`, body: input.patch });
  return readSchemaResponse({ response, schema: coverageCityDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Alta de una zona en su ciudad. */
export async function createCoverageCircle(input: CoverageCircleCreateRequestInput): Promise<ApiOutcome<CoverageCircleDto>> {
  const path = `/api/coverage/cities/${input.cityId}/circles`;
  const response = await sendCoverageWrite({ ...input, method: 'POST', path, body: input.circle });
  return readSchemaResponse({ response, schema: coverageCircleDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}

/** Cambio de una zona (mover, agrandar, tipo, nombre y/o activo). */
export async function updateCoverageCircle(input: CoverageCircleUpdateRequestInput): Promise<ApiOutcome<CoverageCircleDto>> {
  const response = await sendCoverageWrite({ ...input, method: 'PATCH', path: `/api/coverage/circles/${input.id}`, body: input.patch });
  return readSchemaResponse({ response, schema: coverageCircleDtoSchema, invalidMessage: COVERAGE_RESPONSE_ERROR });
}
