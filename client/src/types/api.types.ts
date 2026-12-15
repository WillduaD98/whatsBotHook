// Types que comparten los paneles del admin al hablar con el servidor: props comunes, resultado de una llamada,
// validación de respuestas y forma de una página de listado. Solo types (§25).
import type { z } from 'zod';

/**
 * Ruta de una pantalla del panel, tal como aparece en la barra del navegador ("/", "/login", "/campaigns"…).
 * Empieza con `/`; `navigate` agrega la `/` si falta.
 */
export type PanelPath = string;

/**
 * Contrato del panel para cambiar de pantalla (WD, spec-06 E3): recibe la ruta directa, no un `*Input`. Lo
 * implementa `useNavigation` y lo reciben todas las pantallas como `onNavigate`.
 */
export type NavigateToPanel = (path: PanelPath) => void;

/**
 * Entrada de `apiFetch`: la ruta del servidor (`/api/...`), la sesión (si la hay) y lo demás de `fetch` (método,
 * headers, body).
 */
export type ApiFetchInput = RequestInit & {
  path: string;
  token?: string;
};

/** Entrada de `buildApiUrl`: una ruta del servidor (`/api/...`, `/uploads/...`) o una URL completa. */
export type ApiPathInput = {
  path: string;
};

/** Props comunes de los paneles del admin. */
export type AdminPanelProps = {
  /** Navega a otra ruta del panel (p. ej. `/` para volver). */
  onNavigate: NavigateToPanel;
  authToken: string;
  /** Se llama si el servidor responde 401 (sesión vencida). */
  onUnauthorized: () => void;
};

/** Entrada de los hooks que llaman al servidor: con qué sesión y qué hacer si vence. */
export type ApiAccessInput = Pick<AdminPanelProps, 'authToken' | 'onUnauthorized'>;

/** Respuesta del servidor ya leída: el dato validado, o que la sesión venció (401). Otros errores se lanzan. */
export type ApiOutcome<TData> = { status: 'ok'; data: TData } | { status: 'unauthorized' };

/**
 * Entrada de `useQuietFetch`: la sesión y la llamada que se hace una vez (una función de lib/, fija entre renders, que
 * recibe la sesión y devuelve el dato validado).
 */
export type QuietFetchHookInput<TData> = ApiAccessInput & {
  fetchOnce: (input: Pick<ApiAccessInput, 'authToken'>) => Promise<ApiOutcome<TData>>;
};

/** Entrada de `useApiRequest`: qué hacer si la sesión venció y el mensaje si la llamada falla sin texto propio. */
export type ApiRequestHookInput = Pick<ApiAccessInput, 'onUnauthorized'> & {
  errorMessage: string;
};

/** Entrada de `run` de `useApiRequest` (y base de otras acciones del panel): la llamada al servidor que se manda. */
export type ApiRequestRunInput<TData> = {
  request: () => Promise<ApiOutcome<TData>>;
};

/**
 * Una llamada al servidor a la vez, con su estado: si está en curso, su error y el último dato. `run` devuelve el dato
 * (o `null` si falló o venció la sesión); `reset` borra el dato y el error.
 */
export type ApiRequestState<TData> = {
  busy: boolean;
  error: string | null;
  data: TData | null;
  run: (input: ApiRequestRunInput<TData>) => Promise<TData | null>;
  reset: () => void;
};

/** Entrada de `ApiResponseError`: el texto que respondió el servidor, para mostrarlo tal cual. */
export type ApiResponseErrorInput = {
  message: string;
};

/** El servidor rechazó lo que se mandó (400) con un mensaje claro para mostrar en el panel. */
export type ApiRejection = { status: 'rejected'; message: string };

/** Entrada de la lectura del mensaje de un error: la respuesta HTTP con error. */
export type ApiErrorMessageInput = {
  response: Response;
};

/** Entrada de la lectura de una respuesta: la respuesta, el guard de su forma y el mensaje si no la cumple. */
export type ApiResponseInput<TData> = {
  response: Response;
  isValid: (value: unknown) => value is TData;
  invalidMessage: string;
};

/**
 * Entrada de `readSchemaResponse`: la respuesta, el schema de Zod que debe cumplir su cuerpo y el mensaje si no lo
 * cumple (spec-08, WD: las revisiones nuevas del panel usan Zod).
 */
export type ApiSchemaResponseInput<TSchema extends z.ZodType> = {
  response: Response;
  schema: TSchema;
  invalidMessage: string;
};

/** Cuerpo de una respuesta correcta ya leído como JSON (sin revisar), o que la sesión venció (401). */
export type ApiJsonOutcome = { status: 'ok'; json: unknown } | { status: 'unauthorized' };

/** Tipo que debe tener un campo de una respuesta: los de `typeof`, o texto que puede venir en `null`. */
export type FieldKind = 'string' | 'number' | 'boolean' | 'nullableString';

/** Entrada de la revisión de un campo: su valor y el tipo que debe tener. */
export type FieldKindCheckInput = {
  value: unknown;
  kind: FieldKind;
};

/** Entrada de la revisión de campos: el objeto recibido y el tipo que debe tener cada campo. */
export type FieldTypesInput = {
  value: Record<string, unknown>;
  fields: Readonly<Record<string, FieldKind>>;
};

/** Una página de un listado: sus elementos, el total de coincidencias y qué página/tamaño se pidió. */
export type ListPage<TItem> = {
  items: TItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** Entrada de la revisión de una página: el objeto recibido y el guard de cada elemento. */
export type ListPageCheckInput = {
  value: Record<string, unknown>;
  isItem: (item: unknown) => boolean;
};
