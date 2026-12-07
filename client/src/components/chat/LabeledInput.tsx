// Campo de texto con su etiqueta, como los de las ventanas del chat.
import React from 'react';
import { MODAL_INPUT_STYLE, MODAL_LABEL_STYLE } from '../../lib/modalStyles';
import type { LabeledInputProps } from '../../types/chat.types';

/** Etiqueta y campo de texto. */
export const LabeledInput: React.FC<LabeledInputProps> = ({ label, value, placeholder, disabled, onChange, maxLength }) => (
  <label style={MODAL_LABEL_STYLE}>
    <span>{label}</span>
    <input
      type="text"
      value={value}
      onChange={onChange}
      disabled={disabled}
      maxLength={maxLength}
      placeholder={placeholder}
      style={MODAL_INPUT_STYLE}
    />
  </label>
);
