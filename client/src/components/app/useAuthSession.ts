// Sesión del panel (spec-06 E3): el token guardado, el login, cerrar sesión y las redirecciones (sin sesión → /login;
// con sesión en /login → /). Mismo comportamiento que tenía App.
import { useCallback, useEffect, useState } from 'react';
import { CHATS_PATH, LOGIN_PATH } from '../../lib/routes';
import { clearStoredSession, readStoredToken } from '../../lib/session';
import type { AuthSession, AuthTokenInput, UseAuthSessionInput } from '../../types/auth.types';
import { useLogin } from './useLogin';

/** Token de la sesión, el formulario de login y `signOut` (también se usa cuando el servidor responde 401). */
export function useAuthSession(input: UseAuthSessionInput): AuthSession {
  const { path, navigate } = input;
  const [authToken, setAuthToken] = useState<string | null>(readStoredToken);

  const onLoggedIn = useCallback(
    (session: AuthTokenInput) => {
      setAuthToken(session.token);
      navigate(CHATS_PATH);
    },
    [navigate]
  );
  const login = useLogin({ onLoggedIn });
  const { clearPassword } = login;

  const signOut = useCallback(() => {
    clearStoredSession();
    setAuthToken(null);
    clearPassword();
    navigate(LOGIN_PATH);
  }, [navigate, clearPassword]);

  useEffect(() => {
    if (!authToken && path !== LOGIN_PATH) navigate(LOGIN_PATH);
    if (authToken && path === LOGIN_PATH) navigate(CHATS_PATH);
  }, [authToken, navigate, path]);

  return { authToken, login, signOut };
}
