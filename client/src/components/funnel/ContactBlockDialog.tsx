// Diálogo "Bloquear" / "Desbloquear" (spec-35): qué va a pasar con la persona, el motivo (solo al bloquear) y la nota
// interna. Nada cambia hasta confirmar; si el servidor lo rechaza (ya estaba o ya no estaba bloqueado), su texto sale
// aquí.
import React from 'react';
import { CONTACT_BLOCK_ACTION_LABELS, CONTACT_BLOCK_EFFECT_TEXT, CONTACT_BLOCK_SAVING_LABELS } from '../../lib/contactBlock';
import { cardTitle } from '../../lib/funnelLabels';
import type { ContactBlockDialogProps } from '../../types/contactBlock.types';
import { Dialog } from '../ui/Dialog';
import { DialogActions } from '../ui/DialogActions';
import { ContactBlockFields } from './ContactBlockFields';

/** El aviso de lo que pasa, los campos, el error y los botones Cancelar / Bloquear (o Desbloquear). */
export const ContactBlockDialog: React.FC<ContactBlockDialogProps> = ({ contactBlock }) => {
  const { pending, saving, error, chooseReason, writeNote, close, confirm } = contactBlock;
  const label = pending ? CONTACT_BLOCK_ACTION_LABELS[pending.action] : CONTACT_BLOCK_ACTION_LABELS.block;

  return (
    <Dialog open={pending !== null} title={pending ? `${label} a ${cardTitle({ card: pending.card })}` : label} onClose={close}>
      {pending && (
        <div className="tw:flex tw:flex-col tw:gap-4">
          <p className="tw:m-0 tw:text-sm tw:text-muted">{CONTACT_BLOCK_EFFECT_TEXT[pending.action]}</p>
          <ContactBlockFields pending={pending} chooseReason={chooseReason} writeNote={writeNote} />
          {error && <p role="alert" className="tw:m-0 tw:text-sm tw:text-danger">{error}</p>}
          <DialogActions
            confirmLabel={label}
            savingLabel={CONTACT_BLOCK_SAVING_LABELS[pending.action]}
            saving={saving}
            disabled={pending.action === 'block' && pending.reason === null}
            onCancel={close}
            onConfirm={confirm}
          />
        </div>
      )}
    </Dialog>
  );
};
