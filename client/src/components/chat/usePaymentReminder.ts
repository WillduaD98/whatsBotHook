// Ventana "💳 Recordatorio de pago": lo capturado (número, tipo y datos) y el envío de la plantilla.
import { useState } from 'react';
import { checkPaymentReminderForm, emptyPaymentReminderForm, sendPaymentReminder } from '../../lib/paymentReminder';
import type { ChatSenderInput, PaymentReminderFormChangeInput, PaymentReminderState } from '../../types/chat.types';
import type { MessageDto } from '../../types/message.types';
import { useSendModal } from './useSendModal';

/**
 * Al abrir, la ventana empieza vacía con el número del chat y tipo "antes". El recordatorio puede ir a otro número:
 * el mensaje enviado solo se agrega al historial si es de este chat.
 */
export function usePaymentReminder(input: ChatSenderInput): PaymentReminderState {
  const { conversation, authToken, onUnauthorized, onSent } = input;
  const [form, setForm] = useState(() => emptyPaymentReminderForm({ waId: conversation.waId }));
  const modal = useSendModal({
    onUnauthorized,
    fallbackErrorMessage: 'Error al enviar recordatorio de pago',
    onSent: (message: MessageDto) => {
      if (message.waId === conversation.waId) onSent(message);
    },
    prepare: () => {
      const checked = checkPaymentReminderForm({ form });
      if (!checked.ok) return checked;
      return { ok: true, request: () => sendPaymentReminder({ authToken, numero: checked.numero, tipo: form.tipo, fields: checked.fields }) };
    }
  });

  const openModal = () => {
    setForm(emptyPaymentReminderForm({ waId: conversation.waId }));
    modal.openModal();
  };
  const updateForm = (changes: PaymentReminderFormChangeInput) => setForm((current) => ({ ...current, ...changes }));
  return { ...modal, openModal, form, updateForm };
}
