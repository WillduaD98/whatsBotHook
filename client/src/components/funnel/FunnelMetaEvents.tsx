// Renglones "Meta · …" de la ficha (spec-17 C1b): cómo va cada evento que se le mandó a Meta por esta persona. Si no
// llegó por anuncio no hay eventos y no se pinta nada. Debajo de un rechazo va el "Detalle de Meta" si vino (spec-29).
// Todo es texto de React (§24).
import React from 'react';
import { metaEventDetailLine, metaEventLine } from '../../lib/metaEvents';
import type { FunnelMetaEventsProps } from '../../types/metaEvents.types';

/** Un renglón por evento, del más viejo al más nuevo (así llegan del servidor), con su detalle debajo si lo tiene. */
export const FunnelMetaEvents: React.FC<FunnelMetaEventsProps> = ({ events }) => {
  if (events.length === 0) return null;
  return (
    <ul className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-1 tw:p-0 tw:text-sm tw:text-muted">
      {events.map((event) => {
        const detail = metaEventDetailLine({ event });
        return (
          <li key={event.eventName}>
            {metaEventLine({ event })}
            {detail !== null && <span className="tw:block">{detail}</span>}
          </li>
        );
      })}
    </ul>
  );
};
