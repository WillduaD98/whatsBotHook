// Ventana "💳 Recordatorio de pago": tipo, número y los datos que pide ese tipo; manda la plantilla del recordatorio.
import React from 'react';
import { PAYMENT_REMINDER_INPUTS, showsInput } from '../../lib/paymentReminder';
import type { PaymentReminderModalProps } from '../../types/chat.types';
import { LabeledInput } from './LabeledInput';
import { ModalActions, ModalShell } from './ModalShell';
import { ReminderKindPicker } from './ReminderKindPicker';

/** Botones de tipo, los campos que pide el tipo elegido, el error y "Cancelar" / "Enviar". */
export const PaymentReminderModal: React.FC<PaymentReminderModalProps> = ({ state }) => {
  const { form, sending } = state;
  return (
    <ModalShell title="💳 Recordatorio de pago (plantilla)" busy={sending} onClose={state.close} scrollable>
      <div style={{ marginTop: '10px', display: 'grid', gap: '10px' }}>
        <ReminderKindPicker selected={form.tipo} disabled={sending} onSelect={state.updateForm} />
        {PAYMENT_REMINDER_INPUTS.filter((input) => showsInput({ form, field: input.field })).map((input) => (
          <LabeledInput
            key={input.field}
            label={input.label}
            value={form[input.field]}
            placeholder={input.placeholder}
            disabled={sending}
            onChange={(e) => state.updateForm({ [input.field]: e.target.value })}
          />
        ))}
        {state.error && <div style={{ color: '#b00020', fontSize: '0.9em' }}>{state.error}</div>}
      </div>
      <ModalActions sending={sending} sendDisabled={sending} onCancel={state.close} onSend={state.send} />
    </ModalShell>
  );
};
