// Una opción del diálogo "Mover a…": un radio con su texto, resaltado con el acento cuando está elegido.
import React from 'react';
import type { FunnelMoveOptionProps } from '../../types/funnel.types';

/** Radio de 44 px o más de alto (fácil de tocar en el celular). */
export const FunnelMoveOption: React.FC<FunnelMoveOptionProps> = ({ option, label, checked, choose }) => (
  <label
    className={`tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2.5 tw:rounded-lg tw:border tw:px-3 tw:text-sm ${
      checked ? 'tw:border-accent tw:bg-stale' : 'tw:border-line-strong'
    }`}
  >
    <input type="radio" name="funnel-move" checked={checked} onChange={() => choose({ choice: option })} className="tw:accent-accent" />
    {label}
  </label>
);
