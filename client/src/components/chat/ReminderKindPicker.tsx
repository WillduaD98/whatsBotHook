// Botones para elegir el tipo de recordatorio de pago (el elegido va resaltado).
import React from 'react';
import { optionButtonStyle } from '../../lib/modalStyles';
import { PAYMENT_REMINDER_KIND_OPTIONS } from '../../lib/paymentReminder';
import type { ReminderKindPickerProps } from '../../types/chat.types';

/** Un botón por tipo: Antes del pago, El día de pago, Pago atrasado, Atraso día 2, Atraso Largo. */
export const ReminderKindPicker: React.FC<ReminderKindPickerProps> = ({ selected, disabled, onSelect }) => (
  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
    {PAYMENT_REMINDER_KIND_OPTIONS.map((option) => (
      <button
        key={option.kind}
        type="button"
        onClick={() => onSelect({ tipo: option.kind })}
        disabled={disabled}
        style={optionButtonStyle({ active: selected === option.kind })}
      >
        {option.label}
      </button>
    ))}
  </div>
);
