// Catálogo de niveles en la pantalla 🔥 Piloto (spec-55 E1): las llamadas al servidor con la respuesta revisada por su
// schema, la revisión del formulario y los textos aprobados por WD (títulos, botones, avisos y confirmación de borrar).
import { loyaltyLevelDtoSchema, loyaltyLevelListSchema } from '../schemas/loyaltyLevel.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  LoyaltyLevelDto,
  LoyaltyLevelForm,
  LoyaltyLevelFormCheck,
  LoyaltyLevelFormInput,
  LoyaltyLevelImageRequestInput,
  LoyaltyLevelItemInput,
  LoyaltyLevelListDto,
  LoyaltyLevelNumberRequestInput,
  LoyaltyLevelSaveRequestInput,
  LoyaltyLevelsRequestInput
} from '../types/loyaltyLevel.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { MAX_LOYALTY_LEVEL_NAME_LENGTH, MAX_LOYALTY_LEVEL_NUMBER, MAX_LOYALTY_LEVEL_REWARD_LENGTH } from './limits';

/** El nivel más bajo (regla de negocio, espejo de `MIN_LOYALTY_LEVEL` de server/src/shared/loyaltyLevel.constants.ts). */
const MIN_LOYALTY_LEVEL = 1;

/**
 * Textos de la sección (aprobados por WD, spec-55 E1). La explicación cambió en E2, sin respaldo a otro nivel
 * (aprobada por WD, spec-55 E2).
 */
export const LOYALTY_LEVEL_TEXTS = {
  title: 'Niveles del cliente',
  subtitle:
    'Cada renovación sube un nivel. La imagen es el encabezado del gancho de ese nivel; si un nivel no tiene imagen, a sus clientes no se les manda el gancho y aparece en "Recordatorios no enviados". La recompensa es una nota para el equipo: el sistema no la aplica sola.',
  diskNotice: 'Las imágenes se borran en cada actualización del sistema; vuelve a subirlas si faltan.',
  empty: 'Aún no hay niveles.',
  columns: ['Nivel', 'Nombre', 'Recompensa', 'Imagen'],
  numberLabel: 'Número de nivel',
  nameLabel: 'Nombre (p. ej. Constante)',
  rewardLabel: 'Recompensa (p. ej. desbloquea plazos)',
  add: 'Agregar nivel',
  save: 'Guardar',
  cancel: 'Cancelar',
  edit: 'Editar',
  changeImage: 'Cambiar imagen',
  uploadImage: 'Subir imagen',
  remove: 'Borrar',
  noImage: 'Sin imagen',
  nameRequired: 'Escribe un nombre.',
  numberInvalid: `El nivel debe ser un número entero del ${MIN_LOYALTY_LEVEL} al ${MAX_LOYALTY_LEVEL_NUMBER}.`
} as const;

/** Respaldo si el servidor no manda texto (aprobados por WD, spec-55 E1). */
export const LOYALTY_LEVEL_LOAD_ERROR_MESSAGE = 'Error al cargar los niveles';
export const LOYALTY_LEVEL_SAVE_ERROR_MESSAGE = 'Error al guardar el nivel';

/** Formulario vacío de "Agregar nivel". */
export const EMPTY_LEVEL_FORM: LoyaltyLevelForm = { number: '', name: '', reward: '' };

/** El formulario de "Editar" con lo que ya tiene el nivel. */
export function levelFormOf(input: LoyaltyLevelItemInput): LoyaltyLevelForm {
  const { level } = input;
  return { number: String(level.number), name: level.name, reward: level.reward };
}

/** Revisa el formulario: número entero del 1 al 24 y nombre no vacío (los topes de largo los pone el campo). */
export function checkLevelForm(input: LoyaltyLevelFormInput): LoyaltyLevelFormCheck {
  const number = Number(input.form.number.trim());
  const valid = Number.isInteger(number) && number >= MIN_LOYALTY_LEVEL && number <= MAX_LOYALTY_LEVEL_NUMBER;
  if (!valid) return { ok: false, message: LOYALTY_LEVEL_TEXTS.numberInvalid };
  const name = input.form.name.trim().slice(0, MAX_LOYALTY_LEVEL_NAME_LENGTH);
  if (!name) return { ok: false, message: LOYALTY_LEVEL_TEXTS.nameRequired };
  return { ok: true, body: { number, name, reward: input.form.reward.trim().slice(0, MAX_LOYALTY_LEVEL_REWARD_LENGTH) } };
}

/** Confirmación de "Borrar": "¿Borrar el nivel N (nombre)? Su imagen también se borra." */
export function levelDeleteConfirmText(input: LoyaltyLevelItemInput): string {
  return `¿Borrar el nivel ${input.level.number} (${input.level.name})? Su imagen también se borra.`;
}

/** Pide el catálogo (del nivel más bajo al más alto). */
export async function fetchLoyaltyLevels(input: LoyaltyLevelsRequestInput): Promise<ApiOutcome<LoyaltyLevelListDto>> {
  const response = await apiFetch({ path: '/api/piloto/niveles', token: input.authToken });
  return readSchemaResponse({ response, schema: loyaltyLevelListSchema, invalidMessage: LOYALTY_LEVEL_LOAD_ERROR_MESSAGE });
}

/** "Agregar nivel". Un 409 (ya existe) se lanza con el texto del servidor. */
export async function createLoyaltyLevel(input: LoyaltyLevelSaveRequestInput): Promise<ApiOutcome<LoyaltyLevelDto>> {
  const response = await apiFetch({
    path: '/api/piloto/niveles',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.body),
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: loyaltyLevelDtoSchema, invalidMessage: LOYALTY_LEVEL_SAVE_ERROR_MESSAGE });
}

/** "Editar": nombre y recompensa (el número no cambia). */
export async function updateLoyaltyLevel(input: LoyaltyLevelSaveRequestInput): Promise<ApiOutcome<LoyaltyLevelDto>> {
  const { number, name, reward } = input.body;
  const response = await apiFetch({
    path: `/api/piloto/niveles/${number}`,
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, reward }),
    token: input.authToken
  });
  return readSchemaResponse({ response, schema: loyaltyLevelDtoSchema, invalidMessage: LOYALTY_LEVEL_SAVE_ERROR_MESSAGE });
}

/** "Subir imagen" / "Cambiar imagen" de un nivel. */
export async function uploadLoyaltyLevelImage(input: LoyaltyLevelImageRequestInput): Promise<ApiOutcome<LoyaltyLevelDto>> {
  const form = new FormData();
  form.append('imagen', input.imagen, input.imagen.name);
  const response = await apiFetch({ path: `/api/piloto/niveles/${input.number}/imagen`, method: 'POST', body: form, token: input.authToken });
  return readSchemaResponse({ response, schema: loyaltyLevelDtoSchema, invalidMessage: LOYALTY_LEVEL_SAVE_ERROR_MESSAGE });
}

/** "Borrar": 204 → hecho; 401 → sesión vencida; otro error (409 lo tienen clientes, 404) se lanza con su texto. */
export async function deleteLoyaltyLevel(input: LoyaltyLevelNumberRequestInput): Promise<ApiOutcome<null>> {
  const response = await apiFetch({ path: `/api/piloto/niveles/${input.number}`, method: 'DELETE', token: input.authToken });
  if (response.status === 204) return { status: 'ok', data: null };
  if (response.status === 401) return { status: 'unauthorized' };
  throw new Error((await readApiErrorMessage({ response })) || LOYALTY_LEVEL_SAVE_ERROR_MESSAGE);
}
