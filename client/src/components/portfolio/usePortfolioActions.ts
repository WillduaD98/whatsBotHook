// Estado de los diálogos de la Cartera ("Pago físico", "Actualizar monto" y "Recordatorio"): cuál está abierto y de
// qué renglón, el beneficio elegido para la plantilla de 2 días antes (spec-27), el envío y el texto de error del
// servidor. Nada cambia en la lista hasta que el servidor confirma.
import { useCallback, useState } from 'react';
import { PORTFOLIO_ACTION_ERROR_MESSAGE, registerPhysicalPayment, sendPortfolioReminder, updatePortfolioAmount } from '../../lib/portfolio';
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
      if (target) await run({ send: () => sendPortfolioReminder({ ...target, benefit }), onDone: done });
    },
    benefit,
    chooseBenefit
  };
}
