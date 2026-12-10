// Diálogo "Marcar como atendido" (spec-14 A4b, textos de WD): qué va a pasar con la persona y su motivo completo.
// Nada cambia hasta "Atendido"; si el servidor lo rechaza (ya no está en atención, id no válido), su texto sale aquí.
// El motivo cierra con punto solo si no trae ya su signo (spec-14 A5b, sin doble signo).
import React from 'react';
import { attentionReasonText, cardTitle, FUNNEL_ATTENDED_BUTTON, FUNNEL_ATTENDED_TITLE } from '../../lib/funnelLabels';
import { withClosingPeriod } from '../../lib/text';
import type { FunnelAttendedDialogProps } from '../../types/funnelBoardProps.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';

/** El aviso (en la cola o "Sin contestar"), el error y los botones Cancelar / Atendido. */
export const FunnelAttendedDialog: React.FC<FunnelAttendedDialogProps> = ({ attended }) => {
  const { pending: card, saving, error, close, confirm } = attended;

  return (
    <Dialog open={card !== null} title={FUNNEL_ATTENDED_TITLE} onClose={close}>
      {card && (
        <div className="tw:flex tw:flex-col tw:gap-4">
          {card.attention.status === 'UNANSWERED' ? (
            <p className="tw:m-0 tw:text-sm tw:text-muted">
              <strong className="tw:text-ink">{cardTitle({ card })}</strong> deja de aparecer como Sin contestar.
            </p>
          ) : (
            <p className="tw:m-0 tw:whitespace-pre-line tw:text-sm tw:text-muted">
              <strong className="tw:text-ink">{cardTitle({ card })}</strong> sale de Atención personalizada y el bot vuelve a
              contestarle. Motivo: {withClosingPeriod({ text: attentionReasonText({ attention: card.attention }) })}
            </p>
          )}
          {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
          <DialogActions
            confirmLabel={FUNNEL_ATTENDED_BUTTON}
            savingLabel="Guardando…"
            saving={saving}
            disabled={false}
            onCancel={close}
            onConfirm={confirm}
          />
        </div>
      )}
    </Dialog>
  );
};
