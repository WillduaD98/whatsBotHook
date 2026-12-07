// Sesión del panel guardada en el navegador (spec-06 E3): token, inicio y última actividad en localStorage, y el
// cierre automático por inactividad (15 min) o por duración (8 h). Mismos tiempos y claves que antes.
import type {
  ActivityListenersInput,
  ActivityTracker,
  NewSessionInput,
  NowInput,
  SessionStart,
  StopListening
} from '../types/auth.types';

/** Sin actividad durante este tiempo, la sesión se cierra. */
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

/** Pase lo que pase, la sesión se cierra a las 8 h de haber entrado. */
const ABSOLUTE_SESSION_TIMEOUT_MS = 8 * 60 * 60 * 1000;

/** Cada cuánto se revisa si la sesión venció. */
export const SESSION_CHECK_INTERVAL_MS = 10_000;

/** La última actividad se guarda como mucho una vez en este lapso (no en cada movimiento del mouse). */
const ACTIVITY_WRITE_THROTTLE_MS = 5_000;

/** Claves de la sesión en localStorage. */
const STORAGE_KEYS = { token: 'authToken', loginAt: 'authLoginAt', lastActivityAt: 'authLastActivityAt' } as const;

/** Eventos de la ventana que cuentan como actividad (`passive` donde no se bloquea el scroll). */
const ACTIVITY_EVENTS = [
  { name: 'mousemove', passive: true },
  { name: 'mousedown', passive: true },
  { name: 'keydown', passive: false },
  { name: 'scroll', passive: true },
  { name: 'touchstart', passive: true },
  { name: 'focus', passive: false }
] as const;

/** Token guardado, o `null` si no hay sesión. */
export function readStoredToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.token);
}

/** Guarda la sesión recién abierta: el token y, como inicio y última actividad, este momento. */
export function storeNewSession(input: NewSessionInput): void {
  localStorage.setItem(STORAGE_KEYS.token, input.token);
  localStorage.setItem(STORAGE_KEYS.loginAt, String(input.now));
  localStorage.setItem(STORAGE_KEYS.lastActivityAt, String(input.now));
}

/** Borra la sesión guardada (token, inicio y última actividad). */
export function clearStoredSession(): void {
  Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
}

/** Inicio y última actividad guardados; si faltan, se toma este momento y se guarda. */
export function readSessionStart(input: NowInput): SessionStart {
  const loginAtRaw = localStorage.getItem(STORAGE_KEYS.loginAt);
  const lastActivityAtRaw = localStorage.getItem(STORAGE_KEYS.lastActivityAt);
  const loginAt = loginAtRaw ? Number(loginAtRaw) : input.now;
  const lastActivityAt = lastActivityAtRaw ? Number(lastActivityAtRaw) : input.now;
  if (!loginAtRaw) localStorage.setItem(STORAGE_KEYS.loginAt, String(loginAt));
  if (!lastActivityAtRaw) localStorage.setItem(STORAGE_KEYS.lastActivityAt, String(lastActivityAt));
  return { loginAt, lastActivityAt: Number.isFinite(lastActivityAt) ? lastActivityAt : input.now };
}

/**
 * Registro de actividad: `markActivity` actualiza la última actividad (y la guarda como mucho cada 5 s);
 * `isExpired` usa lo guardado (otra pestaña pudo actualizarlo) y, si no hay, lo de esta pestaña.
 */
export function createActivityTracker(input: SessionStart): ActivityTracker {
  let lastActivity = input.lastActivityAt;
  let lastWrite = 0;
  const markActivity = () => {
    const now = Date.now();
    lastActivity = now;
    if (now - lastWrite <= ACTIVITY_WRITE_THROTTLE_MS) return;
    localStorage.setItem(STORAGE_KEYS.lastActivityAt, String(now));
    lastWrite = now;
  };
  const isExpired = (check: NowInput) => {
    const loginAt = Number(localStorage.getItem(STORAGE_KEYS.loginAt)) || input.loginAt;
    const lastActivityAt = Number(localStorage.getItem(STORAGE_KEYS.lastActivityAt)) || lastActivity;
    return check.now - lastActivityAt > IDLE_TIMEOUT_MS || check.now - loginAt > ABSOLUTE_SESSION_TIMEOUT_MS;
  };
  return { markActivity, isExpired };
}

/** Escucha la actividad del usuario (ventana y pestaña visible); devuelve la función que deja de escuchar. */
export function addActivityListeners(input: ActivityListenersInput): StopListening {
  const { onActivity } = input;
  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') onActivity();
  };
  ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event.name, onActivity, { passive: event.passive }));
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event.name, onActivity));
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
