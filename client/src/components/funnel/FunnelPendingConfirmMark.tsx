// Marca "Por confirmar" de la tarjeta del embudo (spec-36): su solicitud espera "Cita confirmada". Dice cuánto queda
// de las 24 horas para escribirle (avanza sola cada minuto) o, si ya pasaron, que ya no se le puede escribir.
import React from 'react';
import { pendingConfirmText } from '../../lib/funnelConfirmLabels';
import type { FunnelPendingConfirmMarkProps } from '../../types/funnelBoardProps.types';
import { useNow } from './useNow';

/** La línea de la marca: ámbar mientras quedan horas, roja cuando ya no se le puede escribir. */
export const FunnelPendingConfirmMark: React.FC<FunnelPendingConfirmMarkProps> = ({ pendingConfirmation }) => {
  const now = useNow();
  const mark = pendingConfirmText({ pendingConfirmation, now });
  return <span className={`tw:text-xs tw:font-medium ${mark.windowOpen ? 'tw:text-warning' : 'tw:text-danger'}`}>{mark.text}</span>;
};
