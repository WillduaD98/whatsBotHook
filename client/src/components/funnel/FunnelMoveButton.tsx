// Botón "Mover a…" del embudo (spec-14): el mismo en la tarjeta y en la barra de "Detalles del contacto" (§6).
import React from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { FUNNEL_OUTLINE_BUTTON_CLASS } from '../../lib/funnelContact';
import type { FunnelMoveButtonProps } from '../../types/funnelDetail.types';

/** Abre el diálogo "Mover a…" de la tarjeta, sin etapa elegida. */
export const FunnelMoveButton: React.FC<FunnelMoveButtonProps> = ({ card, onOpenMove }) => (
  <button type="button" onClick={() => onOpenMove({ card, to: null })} className={FUNNEL_OUTLINE_BUTTON_CLASS}>
    <ArrowRightLeft size={16} aria-hidden="true" />
    Mover a…
  </button>
);
