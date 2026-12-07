// Login del panel (spec-06 E3): la llamada al servidor, la validación en runtime de su respuesta (§1, §17) sin `as`
// y los mensajes que ve el usuario (los mismos de antes).
import { apiFetch } from './api';
import type { LoginOutcome, LoginRequestInput, LoginResponse } from '../types/auth.types';
import { isRecord } from './apiResponse';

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
