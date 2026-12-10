// Botón "Bloquear" / "Desbloquear" de la barra de "Detalles del contacto" (spec-35): "Desbloquear" si ya está
// bloqueado; si no, "Bloquear". Abre el diálogo, que es donde se elige el motivo y se confirma.
import React from 'react';
import { Ban, ShieldCheck } from 'lucide-react';
import { CONTACT_BLOCK_ACTION_LABELS } from '../../lib/contactBlock';
import { FUNNEL_OUTLINE_BUTTON_CLASS } from '../../lib/funnelContact';
import type { ContactBlockButtonProps } from '../../types/contactBlock.types';

/** Abre el diálogo con la acción que toca según el estado de la tarjeta. */
export const ContactBlockButton: React.FC<ContactBlockButtonProps> = ({ card, open }) => {
  const action = card.block ? 'unblock' : 'block';
  const Icon = card.block ? ShieldCheck : Ban;
  return (
    <button type="button" onClick={() => open({ card, action })} className={FUNNEL_OUTLINE_BUTTON_CLASS}>
      <Icon size={16} aria-hidden="true" />
      {CONTACT_BLOCK_ACTION_LABELS[action]}
    </button>
  );
};
