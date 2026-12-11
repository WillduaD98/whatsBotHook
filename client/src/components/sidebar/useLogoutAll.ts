// "Cerrar todas las sesiones" (spec-49): abre la confirmación, manda la petición y, al terminar, regresa al login
// (la sesión propia también se cerró).
import { useCallback, useState } from 'react';
import { LOGOUT_ALL_TEXTS, requestLogoutAll } from '../../lib/auth';
import type { LogoutAllHookInput, LogoutAllState } from '../../types/auth.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** El diálogo abierto o no y el envío; hecho → `onLogout`; 401 → `onUnauthorized`; otro error → en el diálogo. */
export function useLogoutAll(input: LogoutAllHookInput): LogoutAllState {
  const { authToken, onUnauthorized, onLogout } = input;
  const [open, setOpen] = useState(false);
  const submit = useDialogSubmit({ onUnauthorized, fallbackMessage: LOGOUT_ALL_TEXTS.failed });
  const { clearError, run } = submit;

  const openDialog = useCallback(() => {
    clearError();
    setOpen(true);
  }, [clearError]);
  const close = useCallback(() => setOpen(false), []);
  const confirm = useCallback(
    () => run({ send: () => requestLogoutAll({ authToken }), onDone: () => onLogout() }),
    [run, authToken, onLogout]
  );

  return { open, saving: submit.saving, error: submit.error, openDialog, close, confirm };
}
