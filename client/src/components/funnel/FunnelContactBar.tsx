// Barra superior de "Detalles del contacto" (spec-14 A5b): la flecha para volver al tablero con el título y, a la
// derecha, "Mover a…" (si tiene a dónde moverse), "Bloquear" o "Desbloquear" (si se puede abrir su ficha, spec-35) y
// "Atendido" (si está en atención; en el celular va al final de la ficha).
import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { BUTTON_BASE_CLASS } from '../../lib/buttons';
import { contactTargetOf } from '../../lib/funnel';
import { FUNNEL_BACK_TO_BOARD, FUNNEL_CONTACT_TITLE } from '../../lib/funnelContact';
import type { FunnelContactBarProps } from '../../types/funnelDetail.types';
import { ContactBlockButton } from './ContactBlockButton';
import { FunnelAttendedButton } from './FunnelAttendedButton';
import { FunnelMoveButton } from './FunnelMoveButton';

/** "← Detalles del contacto" y las acciones de la persona abierta (cuando ya cargó). */
export const FunnelContactBar: React.FC<FunnelContactBarProps> = ({ card, onBack, onOpenMove, onOpenAttended, onOpenBlock }) => {
  const attention = card?.attention ?? null;
  const blockable = card !== null && contactTargetOf({ card }) !== null;
  return (
    <header className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-3">
      <div className="tw:flex tw:items-center tw:gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={FUNNEL_BACK_TO_BOARD}
          title={FUNNEL_BACK_TO_BOARD}
          className={`${BUTTON_BASE_CLASS} tw:flex tw:size-11 tw:items-center tw:justify-center tw:rounded-xl tw:border tw:border-line tw:bg-transparent tw:text-ink tw:hover:bg-surface tw:focus-visible:outline-2 tw:focus-visible:outline-accent`}
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <h1 className="tw:m-0 tw:font-display tw:text-2xl tw:font-semibold">{FUNNEL_CONTACT_TITLE}</h1>
      </div>
      <div className="tw:flex tw:items-center tw:gap-2">
        {card && card.allowedMoves.length > 0 && <FunnelMoveButton card={card} onOpenMove={onOpenMove} />}
        {card && blockable && <ContactBlockButton card={card} open={onOpenBlock} />}
        {card && attention && (
          <div className="tw:hidden tw:md:flex">
            <FunnelAttendedButton card={{ ...card, attention }} onOpenAttended={onOpenAttended} />
          </div>
        )}
      </div>
    </header>
  );
};
