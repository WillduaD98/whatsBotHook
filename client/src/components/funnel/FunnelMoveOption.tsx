// Una opción del diálogo "Mover a…": un radio con su texto, resaltado con el acento cuando está elegido (el estilo es
// el de todas las opciones como radio del embudo, radioOptionClass).
import React from 'react';
import { radioOptionClass } from '../../lib/funnelContact';
import type { FunnelMoveOptionProps } from '../../types/funnelBoardProps.types';

/** Radio de 44 px o más de alto (fácil de tocar en el celular). */
export const FunnelMoveOption: React.FC<FunnelMoveOptionProps> = ({ option, label, checked, choose }) => (
  <label className={radioOptionClass({ checked })}>
    <input type="radio" name="funnel-move" checked={checked} onChange={() => choose({ choice: option })} className="tw:accent-accent" />
    {label}
  </label>
);
