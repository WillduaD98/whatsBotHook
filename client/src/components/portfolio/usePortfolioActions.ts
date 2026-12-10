// Estado de los diálogos de la Cartera ("Pago físico", "Actualizar monto", "Recordatorio" y "Teléfono", spec-41): cuál
// está abierto y de qué renglón, el beneficio elegido para la plantilla de 2 días antes (spec-27), el envío y el texto
// de error del servidor. Nada cambia en la lista hasta que el servidor confirma; si el recordatorio se rechaza por
// algo que no es validación (502 de WhatsApp, 409 del piloto, spec-40), la lista se recarga para mostrar
// "⚠ No entregado" y el diálogo sigue abierto con el texto del rechazo.
import { useCallback, useState } from 'react';
import {
  PORTFOLIO_ACTION_ERROR_MESSAGE,
  registerPhysicalPayment,
  sendPortfolioReminderFromDialog,
  updateCreditPhone,
  updatePortfolioAmount
} from '../../lib/portfolio';
import type {
  PilotoReminderBenefit,
  PilotoReminderBenefitInput,
  PortfolioActionsHookInput,
  PortfolioActionsState,
  PortfolioOpenDialog
} from '../../types/portfolio.types';
import { useDialogSubmit } from '../ui/useDialogSubmit';

/** Abre, cierra y confirma las acciones; al guardarse una, cierra y avisa con `onSaved`. */
export function usePortfolioActions(input: PortfolioActionsHookInput): PortfolioActionsState {
  const { authToken, onUnauthorized, onSaved } = input;
  const [dialog, setDialog] = useState<PortfolioOpenDialog | null>(null);
  const [benefit, setBenefit] = useState<PilotoReminderBenefit | null>(null);
  const { saving, error, clearError, run } = useDialogSubmit({ onUnauthorized, fallbackMessage: PORTFOLIO_ACTION_ERROR_MESSAGE });

  const open = useCallback(
    (picked: PortfolioOpenDialog) => {
      clearError();
      setBenefit(null);
      setDialog(picked);
    },
    [clearError]
  );
  const close = useCallback(() => setDialog(null), []);
  const chooseBenefit = useCallback((picked: PilotoReminderBenefitInput) => setBenefit(picked.benefit), []);
  const done = useCallback(() => {
    setDialog(null);
    onSaved();
  }, [onSaved]);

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
      const request = target && { ...target, benefit, onRejectedAfterSend: onSaved };
      if (request) await run({ send: () => sendPortfolioReminderFromDialog(request), onDone: done });
    },
    confirmPhone: async ({ phone }) => {
      if (target) await run({ send: () => updateCreditPhone({ ...target, phone }), onDone: done });
    },
    benefit,
    chooseBenefit
  };
}
