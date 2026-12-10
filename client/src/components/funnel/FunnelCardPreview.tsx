// Copia de la tarjeta que sigue al puntero mientras se arrastra (spec-36, DragOverlay de @dnd-kit/core): como cada
// columna tiene su propio scroll, la tarjeta original quedaría recortada dentro de su columna; esta va por encima.
import React from 'react';
import { cardTitle } from '../../lib/funnelLabels';
import type { FunnelCardPreviewProps } from '../../types/funnelBoardProps.types';

/** El nombre o número de la tarjeta, con el mismo ancho y aspecto que en la columna. */
export const FunnelCardPreview: React.FC<FunnelCardPreviewProps> = ({ card }) => (
  <article className="tw:cursor-grabbing tw:rounded-xl tw:border tw:border-accent tw:bg-surface tw:p-3 tw:text-sm tw:font-semibold tw:text-ink tw:shadow-2xl">
    {cardTitle({ card })}
  </article>
);
