// Login del panel (spec-06 E3): la llamada al servidor, la validación en runtime de su respuesta (§1, §17) sin `as`
// y los mensajes que ve el usuario (los mismos de antes). También "Cerrar todas las sesiones" (spec-49).
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type { LoginOutcome, LoginRequestInput, LoginResponse, LogoutAllRequestInput } from '../types/auth.types';
import { isRecord, readApiErrorMessage } from './apiResponse';

/** Textos de "Cerrar todas las sesiones" (spec-49); la pregunta la aprobó WD. */
export const LOGOUT_ALL_TEXTS = {
  button: 'Cerrar todas las sesiones',
  question: '¿Cerrar la sesión en todas las computadoras y celulares? Tendrás que volver a entrar.',
  confirm: 'Cerrar todas',
  saving: 'Cerrando…',
  failed: 'No se pudieron cerrar las sesiones'
} as const;

/**
 * Cierra las sesiones de todos los usuarios del panel, la propia incluida. 204 → hecho; 401 → sesión vencida; otro
 * error → se lanza con el mensaje del servidor (p. ej. el 429 "Vas muy rápido…").
 */
export async function requestLogoutAll(input: LogoutAllRequestInput): Promise<ApiOutcome<null>> {
  const response = await apiFetch({ path: '/api/auth/logout-all', method: 'POST', token: input.authToken });
  if (response.status === 204) return { status: 'ok', data: null };
  if (response.status === 401) return { status: 'unauthorized' };
  throw new Error(await readApiErrorMessage({ response }));
}

/** Mensajes del login, tal como estaban. */
export const LOGIN_MESSAGES = {
  rateLimited: 'Demasiados intentos. Intenta más tarde.',
  invalidCredentials: 'Usuario o contraseña incorrectos',
  invalidResponse: 'Respuesta inválida del servidor',
  connectionError: 'Error de conexión al iniciar sesión'
} as const;

/** Tras demasiados intentos (429), el botón de login queda bloqueado este tiempo. */
export const LOGIN_COOLDOWN_MS = 30_000;

/** Respuesta del login válida: trae un `token` de texto no vacío. */
export function isLoginResponse(value: unknown): value is LoginResponse {
  return isRecord(value) && typeof value.token === 'string' && value.token !== '';
}

/**
 * Pide la sesión al servidor. 429 → demasiados intentos; otro error HTTP → credenciales incorrectas; respuesta sin
 * token → inválida. Un error de red (o un cuerpo que no es JSON) se lanza.
 */
export async function requestLogin(input: LoginRequestInput): Promise<LoginOutcome> {
  const response = await apiFetch({
    path: '/api/auth/login',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: input.username, password: input.password })
  });
  if (response.status === 429) return { kind: 'rateLimited' };
  if (!response.ok) return { kind: 'invalidCredentials' };

  const json: unknown = await response.json();
  return isLoginResponse(json) ? { kind: 'ok', token: json.token } : { kind: 'invalidResponse' };
}
