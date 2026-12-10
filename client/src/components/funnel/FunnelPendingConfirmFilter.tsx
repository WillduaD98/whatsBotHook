// Contador "N por confirmar" junto a las pestañas del embudo (spec-36): cuántas tarjetas de la pestaña esperan "Cita
// confirmada" (lo cuenta el servidor). Al tocarlo, el tablero muestra solo esas tarjetas; al tocarlo otra vez, todas.
import React from 'react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import { pendingConfirmCountText } from '../../lib/funnelConfirmLabels';
import type { FunnelPendingConfirmFilterProps } from '../../types/funnelBoardProps.types';

/** Botón que pone o quita el filtro; resaltado mientras está puesto. Nada mientras carga la primera vez. */
export const FunnelPendingConfirmFilter: React.FC<FunnelPendingConfirmFilterProps> = ({ count, active, onToggle }) => {
  if (count === null) return null;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      className={`${BUTTON_BASE_CLASS} tw:flex tw:h-11 tw:items-center tw:gap-2 tw:rounded-xl tw:border tw:px-4 tw:text-sm tw:font-medium ${
        active ? 'tw:border-warning tw:bg-stale tw:text-ink' : 'tw:border-line tw:bg-surface tw:text-muted tw:hover:text-ink'
      }`}
    >
      {pendingConfirmCountText({ count })}
    </button>
  );
};
