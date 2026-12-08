// Avatar de "Detalles del contacto" (spec-14 A5b): las iniciales de la persona, sin fotos; si su título es un número
// (no dio nombre), un ícono de persona.
import React from 'react';
import { UserRound } from 'lucide-react';
import { initialsOf } from '../../lib/text';
import type { FunnelAvatarProps } from '../../types/funnelDetail.types';

/** Círculo con las iniciales; decorativo (el nombre ya va escrito al lado). */
export const FunnelAvatar: React.FC<FunnelAvatarProps> = ({ name }) => {
  const initials = initialsOf({ text: name });
  return (
    <span
      aria-hidden="true"
      className="tw:flex tw:size-14 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:border tw:border-stale-line tw:bg-stale tw:font-display tw:text-lg tw:font-semibold tw:text-accent-light"
    >
      {initials || <UserRound size={24} />}
    </span>
  );
};
