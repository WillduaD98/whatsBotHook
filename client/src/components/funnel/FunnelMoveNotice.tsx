// Texto del aviso de "No cumplió condiciones" después de mover a Perdido (spec-44): si salió, si salió pero pasaron
// 24 h, o por qué no salió. Se muestra arriba del tablero o de la ficha hasta que se cierra o se abre otro
// movimiento. Sin texto ("Mover sin avisar" u otro movimiento), no se muestra.
import React from 'react';
import { X } from 'lucide-react';
import { BUTTON_BORDERLESS_CLASS } from '../../lib/buttons';
import type { FunnelMoveDialogProps } from '../../types/funnelBoardProps.types';

/** Recuadro con el texto y un botón para cerrarlo. */
export const FunnelMoveNotice: React.FC<FunnelMoveDialogProps> = ({ move }) => {
  const { noticeText, dismissNotice } = move;
  if (!noticeText) return null;
  return (
    <div role="status" className="tw:flex tw:items-start tw:gap-3 tw:rounded-xl tw:border tw:border-line-strong tw:bg-stale tw:px-4 tw:py-3 tw:text-sm">
      <p className="tw:m-0 tw:flex-1 tw:text-ink">{noticeText}</p>
      <button
        type="button"
        onClick={dismissNotice}
        aria-label="Cerrar aviso"
        className={`${BUTTON_BORDERLESS_CLASS} tw:bg-transparent tw:p-0 tw:text-muted tw:hover:text-ink`}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
};
