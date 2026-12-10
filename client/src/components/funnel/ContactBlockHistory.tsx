// "Bloqueos" de la ficha (spec-35): cada bloqueo y desbloqueo de la persona, con su motivo, la nota interna (si hay),
// quién lo hizo y cuándo; lo más reciente primero, como lo manda el servidor. Sin bloqueos, la sección no se muestra.
import React from 'react';
import { Ban } from 'lucide-react';
import { CONTACT_BLOCK_HISTORY_TITLE, contactBlockChangeText } from '../../lib/contactBlock';
import { changeByLine } from '../../lib/funnelLabels';
import type { ContactBlockHistoryProps } from '../../types/contactBlock.types';
import { FunnelInfoSection } from './FunnelInfoSection';

/** Una lista con un renglón por cambio. */
export const ContactBlockHistory: React.FC<ContactBlockHistoryProps> = ({ changes }) => {
  if (changes.length === 0) return null;
  return (
    <FunnelInfoSection icon={Ban} title={CONTACT_BLOCK_HISTORY_TITLE}>
      <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-3 tw:p-0">
        {changes.map((change) => (
          <li key={`${change.at}-${change.action}`} className="tw:flex tw:flex-col tw:gap-0.5 tw:text-sm">
            <span className="tw:text-ink">{contactBlockChangeText({ change })}</span>
            {change.note && <span className="tw:whitespace-pre-line tw:text-muted">{change.note}</span>}
            <span className="tw:text-xs tw:text-muted">{changeByLine(change)}</span>
          </li>
        ))}
      </ol>
    </FunnelInfoSection>
  );
};
