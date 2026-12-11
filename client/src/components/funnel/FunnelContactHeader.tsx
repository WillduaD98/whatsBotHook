// Encabezado de la ficha en "Detalles del contacto" (spec-14 A5b/A5c): avatar con iniciales, el nombre (o número),
// en qué pregunta va, el día de la visita y lo autorizado al colocar ("Autorizado: $15,000 · Semanal", spec-46) (cada
// uno solo si hay dato; los dos primeros con los mismos textos que la tarjeta, §6), y la
// pastilla de etapa con cuánto lleva en ella y su número (FunnelStagePill, §6) y, si está bloqueado o tiene la marca
// de atención, su sello (spec-35).
import React from 'react';
import { cardTitle, stepLine, visitLine } from '../../lib/funnelLabels';
import { placedLine } from '../../lib/funnelPlaced';
import type { FunnelContactHeaderProps } from '../../types/funnelDetail.types';
import { ContactBlockSeal } from './ContactBlockSeal';
import { FunnelAvatar } from './FunnelAvatar';
import { FunnelStagePill } from './FunnelStagePill';

/**
 * Avatar a la izquierda; nombre, "Va en:", "Visita:" y "Autorizado:" en chico (si hay dato), etapa y número a la
 * derecha.
 */
export const FunnelContactHeader: React.FC<FunnelContactHeaderProps> = ({ card, placed }) => {
  const title = cardTitle({ card });
  const lines = [
    stepLine({ prospect: card.prospect }),
    visitLine({ prospect: card.prospect }),
    placed ? placedLine({ placed }) : null
  ];
  return (
    <header className="tw:flex tw:items-center tw:gap-4">
      <FunnelAvatar name={title} />
      <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
        <h2 className="tw:m-0 tw:truncate tw:font-display tw:text-xl tw:font-semibold tw:text-ink">{title}</h2>
        {lines.map((line) =>
          line ? (
            <span key={line} className="tw:-mt-1 tw:truncate tw:text-xs tw:text-muted">
              {line}
            </span>
          ) : null
        )}
        <FunnelStagePill card={card} />
        <ContactBlockSeal card={card} />
      </div>
    </header>
  );
};
