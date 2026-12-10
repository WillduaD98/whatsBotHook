// Mensajes sin responder de una persona en atención personalizada (spec-14 A6b, maqueta aprobada por WD): punto azul con
// un parpadeo suave (quieto si el sistema pide menos movimiento) y "N mensajes sin responder · hace N"; "Respondido" en
// gris si no tiene. Lo usan la tarjeta y el recuadro de atención de la ficha.
import React from 'react';
import { pendingLabel } from '../../lib/funnelLabels';
import type { FunnelPendingInfoProps } from '../../types/funnelBoardProps.types';

/** Tamaño del texto: más chico en la tarjeta que en la ficha. */
const TEXT_SIZE: Readonly<Record<FunnelPendingInfoProps['size'], string>> = { card: 'tw:text-xs', box: 'tw:text-sm' };

/** El punto y el texto, o "Respondido". */
export const FunnelPendingInfo: React.FC<FunnelPendingInfoProps> = ({ pending, size }) => (
  <span className={`tw:flex tw:items-center tw:gap-2 ${TEXT_SIZE[size]} ${pending ? 'tw:font-medium tw:text-accent-light' : 'tw:text-muted'}`}>
    {pending && <span aria-hidden="true" className="tw:size-2 tw:flex-none tw:animate-pulse tw:rounded-full tw:bg-accent tw:motion-reduce:animate-none" />}
    {pendingLabel({ pending, now: new Date() })}
  </span>
);
