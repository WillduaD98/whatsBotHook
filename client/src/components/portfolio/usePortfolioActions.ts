// Estado de los diálogos de la Cartera ("Pago físico", "Actualizar monto", "Recordatorio", "Teléfono", spec-41, y
// "Con acuerdo", spec-50 E2): cuál está abierto y de qué renglón, el envío y el texto de error del servidor. Nada
// cambia en la lista hasta que el servidor confirma; si el recordatorio se rechaza por algo que no es validación (502 de
// WhatsApp, 409 del piloto, spec-40), la lista se recarga para mostrar "⚠ No entregado" y el diálogo sigue abierto con
// el texto del rechazo. "Con acuerdo" y el beneficio se guardan al cambiarlos y su diálogo sigue abierto, ya cambiado.
import { useCallback, useState } from 'react';
import {
  PORTFOLIO_ACTION_ERROR_MESSAGE,
  registerPhysicalPayment,
  sendPortfolioReminderFromDialog,
  updateCreditPhone,
  updatePortfolioAmount,
  updateReminderAgreement,
  updateReminderBenefit
} from '../../lib/portfolio';
import type { DialogSubmitDoneInput } from '../../types/dialog.types';
import type {
  PortfolioActionsHookInput,
  PortfolioActionsState,
  PortfolioDialogClosers,
  PortfolioDialogClosersInput,
  PortfolioOpenDialog,
  PortfolioRowDto
} from '../../types/portfolio.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/**
 * Cómo termina un diálogo: cerrarlo sin guardar, cerrarlo tras guardar (y recargar la lista) o dejar "Con acuerdo"
 * abierto con el renglón que respondió el servidor (y recargar la lista).
 */
function useDialogClosers(input: PortfolioDialogClosersInput): PortfolioDialogClosers {
  const { setDialog, onSaved } = input;
  const close = useCallback(() => setDialog(null), [setDialog]);
  const done = useCallback(() => {
    setDialog(null);
    onSaved();
  }, [setDialog, onSaved]);
  const keepOpen = useCallback(
    ({ data }: DialogSubmitDoneInput<PortfolioRowDto>) => {
      setDialog({ kind: 'agreement', row: data });
      onSaved();
    },
    [setDialog, onSaved]
  );
  return { close, done, keepOpen };
}

/** Abre, cierra y confirma las acciones; al guardarse una, cierra (o sigue abierto, "Con acuerdo") y avisa. */
export function usePortfolioActions(input: PortfolioActionsHookInput): PortfolioActionsState {
  const { authToken, onUnauthorized, onSaved } = input;
  const [dialog, setDialog] = useState<PortfolioOpenDialog | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: PORTFOLIO_ACTION_ERROR_MESSAGE });
  const { close, done, keepOpen } = useDialogClosers({ setDialog, onSaved });

  const open = useCallback(
    (picked: PortfolioOpenDialog) => {
      clearError();
      setDialog(picked);
    },
    [clearError]
  );

  const target = dialog ? { authToken, numeroCredito: dialog.row.numeroCredito, dueDay: dialog.row.dueDay } : null;

  return {
    dialog,
    saving,
    error,
    open,
    close,
    confirmPhysical: async (payment) => {
      if (target) await run({ send: () => registerPhysicalPayment({ ...target, ...payment }), onDone: done });
    },
    confirmAmount: async (change) => {
      if (target) await run({ send: () => updatePortfolioAmount({ ...target, ...change }), onDone: done });
    },
    confirmReminder: async () => {
      const request = target && { ...target, onRejectedAfterSend: onSaved };
      if (request) await run({ send: () => sendPortfolioReminderFromDialog(request), onDone: done });
    },
    confirmPhone: async ({ phone }) => {
      if (target) await run({ send: () => updateCreditPhone({ ...target, phone }), onDone: done });
    },
    confirmAgreement: async ({ on }) => {
      if (target) await run({ send: () => updateReminderAgreement({ ...target, on }), onDone: keepOpen });
    },
    confirmBenefit: async ({ benefit }) => {
      if (target) await run({ send: () => updateReminderBenefit({ ...target, benefit }), onDone: keepOpen });
    }
  };
}
