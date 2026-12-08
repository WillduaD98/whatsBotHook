// Botón "Atendido" de la atención personalizada (spec-14 A4b): el mismo en la tarjeta, en la barra de "Detalles del
// contacto" y al final de la ficha en el celular (§6).
import React from 'react';
import { CheckCheck } from 'lucide-react';
import { FUNNEL_OUTLINE_BUTTON_CLASS } from '../../lib/funnelContact';
import { FUNNEL_ATTENDED_BUTTON } from '../../lib/funnelLabels';
import type { FunnelAttendedButtonProps } from '../../types/funnelDetail.types';

/** Abre el diálogo "Marcar como atendido" de la tarjeta. */
export const FunnelAttendedButton: React.FC<FunnelAttendedButtonProps> = ({ card, onOpenAttended }) => (
  <button type="button" onClick={() => onOpenAttended({ card })} className={FUNNEL_OUTLINE_BUTTON_CLASS}>
    <CheckCheck size={16} aria-hidden="true" />
    {FUNNEL_ATTENDED_BUTTON}
  </button>
);
