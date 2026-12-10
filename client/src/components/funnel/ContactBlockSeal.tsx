// Sello de un contacto en la tarjeta del tablero y en el encabezado de la ficha (spec-35): el rojo si está bloqueado
// ("🚫 Bloqueado · motivo", y "· detectado automáticamente" si lo puso el sistema) o el de atención si es un moroso
// que el equipo desbloqueó a mano y volvió a pedir crédito (WD 2026-12-10). En el chat, el de bloqueo va en su
// subtítulo.
import React from 'react';
import { contactSealOf } from '../../lib/contactBlock';
import type { ContactBlockSealProps, ContactSealTone } from '../../types/contactBlock.types';

/** Colores de cada sello: rojo el bloqueo, ámbar la marca de atención. */
const SEAL_TONE_CLASS: Readonly<Record<ContactSealTone, string>> = {
  BLOCK: 'tw:border-danger/50 tw:bg-danger/10 tw:text-danger',
  ATTENTION: 'tw:border-warning/50 tw:bg-warning/10 tw:text-warning'
};

/** Pastilla con el texto del sello; sin bloqueo ni marca no se muestra. */
export const ContactBlockSeal: React.FC<ContactBlockSealProps> = ({ card }) => {
  const seal = contactSealOf({ card });
  if (!seal) return null;
  return (
    <span
      className={`tw:inline-flex tw:w-fit tw:items-center tw:rounded-full tw:border tw:px-2.5 tw:py-0.5 tw:text-xs tw:font-semibold ${SEAL_TONE_CLASS[seal.tone]}`}
    >
      {seal.text}
    </span>
  );
};
