// Lectura y validación en runtime de las respuestas del servidor que comparten los paneles (§1, §17): el JSON llega
// como `unknown` y solo pasa a type si tiene la forma esperada, sin `as`. Las revisiones nuevas usan un schema de Zod
// (`readSchemaResponse`, spec-08; `readRejectableSchemaResponse` si un diálogo muestra el texto del rechazo); las
// viejas (`readApiResponse` + guard) pasan a Zod cuando se toque cada una.
import type { z } from 'zod';
import { ApiResponseError } from './apiError';
import type {
  ApiErrorMessageInput,
  ApiJsonOutcome,
  ApiOutcome,
  ApiRejection,
  ApiResponseInput,
  ApiSchemaResponseInput,
  FieldKind,
  FieldKindCheckInput,
  FieldTypesInput,
  ListPageCheckInput
} from '../types/api.types';
import type { DialogSubmitOutcome } from '../types/dialog.types';
import type { TextInput } from '../types/text.types';

/** Campos numéricos de una página de listado (los `items` se revisan aparte). */
const LIST_PAGE_FIELDS: Readonly<Record<'total' | 'page' | 'pageSize', FieldKind>> = {
  total: 'number',
  page: 'number',
  pageSize: 'number'
};

/**
 * Respuestas de error con un texto del servidor para mostrar tal cual en un diálogo: 400 dato o día inválido, 404 ya
 * no existe, 409 conflicto (ya atendida, ya cambió, cerrada, 24 h). Única lista para los diálogos (spec-55 E3c).
 */
export const DIALOG_REJECTION_STATUSES: readonly number[] = [400, 404, 409];

/** Objeto JSON (no `null` ni arreglo), para poder leer sus campos. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** El valor cumple el tipo pedido (`nullableString` = texto o `null`). */
function matchesKind(input: FieldKindCheckInput): boolean {
  const { value, kind } = input;
  return kind === 'nullableString' ? value === null || typeof value === 'string' : typeof value === kind;
}

/** Cada campo pedido existe en el objeto con el tipo indicado. */
export function hasFieldTypes(input: FieldTypesInput): boolean {
  return Object.entries(input.fields).every(([field, kind]) => matchesKind({ value: input.value[field], kind }));
}

/** El objeto tiene forma de página: total/página/tamaño numéricos y cada elemento válido según `isItem`. */
export function hasListPageShape(input: ListPageCheckInput): boolean {
  const { value } = input;
  if (!hasFieldTypes({ value, fields: LIST_PAGE_FIELDS })) return false;
  return Array.isArray(value.items) && value.items.every(input.isItem);
}

/** El texto como JSON, o `undefined` si no es JSON válido. */
function parseJsonOrUndefined(input: TextInput): unknown {
  try {
    const json: unknown = JSON.parse(input.text);
    return json;
  } catch {
    return undefined;
  }
}

/** Mensaje de una respuesta de error: el `message` del JSON `{ message }` si lo trae; si no, el texto tal cual. */
export async function readApiErrorMessage(input: ApiErrorMessageInput): Promise<string> {
  const text = await input.response.text();
  const json = parseJsonOrUndefined({ text });
  return isRecord(json) && typeof json.message === 'string' ? json.message : text;
}

/**
 * Cuerpo JSON de una respuesta correcta, sin revisar todavía: 401 → sesión vencida; otro error HTTP → se lanza un
 * `ApiResponseError` con el mensaje limpio del servidor (`readApiErrorMessage`: solo el texto, sin `{"message":…}`).
 */
async function readOkJson(input: ApiErrorMessageInput): Promise<ApiJsonOutcome> {
  const { response } = input;
  if (response.status === 401) return { status: 'unauthorized' };
  if (!response.ok) throw new ApiResponseError({ message: await readApiErrorMessage({ response }) });
  const json: unknown = await response.json();
  return { status: 'ok', json };
}

/** Lee la respuesta (ver `readOkJson`); cuerpo con forma inesperada → se lanza con `invalidMessage`. */
export async function readApiResponse<TData>(input: ApiResponseInput<TData>): Promise<ApiOutcome<TData>> {
  const outcome = await readOkJson({ response: input.response });
  if (outcome.status === 'unauthorized') return outcome;
  if (!input.isValid(outcome.json)) throw new Error(input.invalidMessage);
  return { status: 'ok', data: outcome.json };
}

/**
 * Lee la respuesta y revisa su cuerpo con un schema de Zod (`safeParse`, spec-08): devuelve los datos ya validados.
 * Cuerpo que no cumple → se lanza con `invalidMessage` (nunca el error de Zod, que no va a pantalla).
 */
export async function readSchemaResponse<TSchema extends z.ZodType>(
  input: ApiSchemaResponseInput<TSchema>
): Promise<ApiOutcome<z.output<TSchema>>> {
  const outcome = await readOkJson({ response: input.response });
  if (outcome.status === 'unauthorized') return outcome;
  const parsed = input.schema.safeParse(outcome.json);
  if (!parsed.success) throw new Error(input.invalidMessage);
  return { status: 'ok', data: parsed.data };
}

/**
 * Como `readSchemaResponse`, para un diálogo: si el servidor lo rechaza con un texto para el operador (400 dato o día
 * inválido, 404 ya no existe, 409 conflicto), lo devuelve como rechazo para mostrarlo tal cual (spec-55 E3c).
 */
export async function readRejectableSchemaResponse<TSchema extends z.ZodType>(
  input: ApiSchemaResponseInput<TSchema>
): Promise<DialogSubmitOutcome<z.output<TSchema>>> {
  const rejection = await readDialogRejection({ response: input.response });
  return rejection ?? readSchemaResponse(input);
}

/**
 * El rechazo con texto para el operador (uno de `DIALOG_REJECTION_STATUSES`) con el mensaje del servidor, o `null` si
 * la respuesta no es uno de esos (sigue el manejo normal). La usan los diálogos que muestran el rechazo tal cual.
 */
export async function readDialogRejection(input: ApiErrorMessageInput): Promise<ApiRejection | null> {
  const { response } = input;
  if (!DIALOG_REJECTION_STATUSES.includes(response.status)) return null;
  return { status: 'rejected', message: await readApiErrorMessage({ response }) };
}
