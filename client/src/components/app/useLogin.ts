// Formulario de login del panel (spec-06 E3): lo escrito, el envío, los mensajes de error de siempre y la espera de
// 30 s tras demasiados intentos. La llamada y la validación de la respuesta viven en lib/auth.ts.
import { useCallback, useState } from 'react';
import { LOGIN_COOLDOWN_MS, LOGIN_MESSAGES, requestLogin } from '../../lib/auth';
import { storeNewSession } from '../../lib/session';
import type { LoginState, UseLoginInput } from '../../types/auth.types';

/** Un envío a la vez; al entrar guarda la sesión, borra la contraseña escrita y avisa con `onLoggedIn`. */
export function useLogin(input: UseLoginInput): LoginState {
  const { onLoggedIn } = input;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const clearPassword = useCallback(() => setPassword(''), []);

  const submit = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const outcome = await requestLogin({ username: username.trim(), password });
      if (outcome.kind === 'rateLimited') setCooldownUntil(Date.now() + LOGIN_COOLDOWN_MS);
      if (outcome.kind !== 'ok') {
        setError(LOGIN_MESSAGES[outcome.kind]);
        return;
      }
      storeNewSession({ token: outcome.token, now: Date.now() });
      clearPassword();
      onLoggedIn({ token: outcome.token });
    } catch {
      setError(LOGIN_MESSAGES.connectionError);
    } finally {
      setLoading(false);
    }
  };

  const coolingDown = cooldownUntil !== null && Date.now() < cooldownUntil;
  return { username, setUsername, password, setPassword, error, loading, blocked: loading || coolingDown, submit, clearPassword };
}
