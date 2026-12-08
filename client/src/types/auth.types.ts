// Types de la sesión del panel (spec-06 E3): el login, su resultado, el cierre por inactividad o por duración y el
// estado de sesión que usa App. Solo types (§25); los valores y llamadas viven en lib/auth.ts y lib/session.ts.
import type { Navigation } from './routes.types';

/** Entrada de `requestLogin`: usuario (ya sin espacios de borde) y contraseña. */
export type LoginRequestInput = {
  username: string;
  password: string;
};

/** Respuesta válida del login: el token de la sesión (texto no vacío). */
export type LoginResponse = {
  token: string;
};

/**
 * Resultado del login: entró (con su token), demasiados intentos (429), credenciales incorrectas u otra respuesta
 * no válida del servidor. Un error de red se lanza.
 */
export type LoginOutcome =
  | { kind: 'ok'; token: string }
  | { kind: 'rateLimited' }
  | { kind: 'invalidCredentials' }
  | { kind: 'invalidResponse' };

/** Entrada de quien recibe la sesión recién abierta: el token. */
export type AuthTokenInput = {
  token: string;
};

/** Entrada de `useLogin`: qué hacer cuando el login sale bien. */
export type UseLoginInput = {
  onLoggedIn: (input: AuthTokenInput) => void;
};

/** Estado y acciones del formulario de login. */
export type LoginState = {
  username: string;
  setUsername: (username: string) => void;
  password: string;
  setPassword: (password: string) => void;
  error: string | null;
  loading: boolean;
  /** Cargando o en espera tras demasiados intentos: el botón no se puede usar. */
  blocked: boolean;
  submit: () => Promise<void>;
  clearPassword: () => void;
};

/** Entrada de `useAuthSession`: la ruta actual y cómo navegar (para redirigir a `/login` o a `/`). */
export type UseAuthSessionInput = Navigation;

/** Sesión del panel: el token (o `null` sin sesión), el login y cerrar sesión. */
export type AuthSession = {
  authToken: string | null;
  login: LoginState;
  signOut: () => void;
};

/** Entrada de `useSessionTimeout`: la sesión actual y qué hacer cuando vence. */
export type SessionTimeoutInput = {
  authToken: string | null;
  onExpire: () => void;
};

/** Entrada que solo lleva la hora actual en milisegundos desde 1970 (epoch ms, `Date.now()`). */
export type NowMsInput = {
  now: number;
};

/** Entrada de `storeNewSession`: el token recién recibido y la hora actual. */
export type NewSessionInput = AuthTokenInput & NowMsInput;

/** Función que deja de escuchar la actividad del usuario. */
export type StopListening = () => void;

/** Momentos de la sesión guardada: cuándo se inició y la última actividad (epoch ms). */
export type SessionStart = {
  loginAt: number;
  lastActivityAt: number;
};

/** Registro de actividad de la sesión: marcar actividad y saber si ya venció. */
export type ActivityTracker = {
  markActivity: () => void;
  isExpired: (input: NowMsInput) => boolean;
};

/** Entrada de `addActivityListeners`: qué hacer cada vez que el usuario muestra actividad. */
export type ActivityListenersInput = {
  onActivity: () => void;
};

/** Props del formulario de login. */
export type LoginFormProps = {
  login: LoginState;
};

/** Props de un campo del login (usuario o contraseña). */
export type LoginFieldProps = {
  label: string;
  type: 'text' | 'password';
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  disabled: boolean;
};
