// Aviso del Embudo de los morosos que detectó el sistema (spec-35), bajo el encabezado: cuántos en los últimos días y
// sus nombres, que abren su ficha para revisarlos; los que no se bloquearon porque el equipo ya los había desbloqueado
// a mano dicen "no bloqueado" (WD 2026-12-10). Si no cargó o no hay nadie, no se muestra.
import React from 'react';
import { Ban } from 'lucide-react';
import { BUTTON_BORDERLESS_CLASS } from '../../lib/buttons';
import { autoBlockNoticeSummary, CONTACT_BLOCK_ATTENTION_TEXTS } from '../../lib/contactBlock';
import { contactTargetOf } from '../../lib/funnel';
import { cardTitle } from '../../lib/funnelLabels';
import type { AutoBlockNoticeProps } from '../../types/contactBlock.types';

/** Recuadro rojo con el resumen y un botón por persona. */
export const AutoBlockNotice: React.FC<AutoBlockNoticeProps> = ({ notice, onOpenDetail }) => {
  if (!notice || notice.total === 0) return null;
  return (
    <div role="status" className="tw:flex tw:items-start tw:gap-3 tw:rounded-xl tw:border tw:border-danger/40 tw:bg-danger/10 tw:px-4 tw:py-3 tw:text-sm">
      <Ban size={18} aria-hidden="true" className="tw:mt-0.5 tw:shrink-0 tw:text-danger" />
      <div className="tw:flex tw:flex-col tw:gap-1.5">
        <p className="tw:m-0 tw:text-ink">{autoBlockNoticeSummary({ notice })}</p>
        <ul className="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-x-3 tw:gap-y-1 tw:p-0">
          {notice.items.map(({ action, card }) => (
            <li key={card.waId}>
              <button
                type="button"
                onClick={() => onOpenDetail({ card })}
                disabled={contactTargetOf({ card }) === null}
                className={`${BUTTON_BORDERLESS_CLASS} tw:bg-transparent tw:p-0 tw:text-left tw:text-accent-light tw:underline tw:hover:text-ink`}
              >
                {cardTitle({ card })}
              </button>
              {action === 'ATTENTION' && <span className="tw:text-warning"> · {CONTACT_BLOCK_ATTENTION_TEXTS.notBlocked}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
