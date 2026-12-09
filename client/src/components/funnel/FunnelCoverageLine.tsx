// Línea de cobertura de la tarjeta (spec-32): "📍 Ciudad · Zona · Con cobertura · Ver en mapa". El link abre Google
// Maps en el punto que mandó el cliente, en otra pestaña (mismo link de la ficha, spec-28). Solo el nombre de la
// tarjeta abre la ficha, así que el clic del link no la abre.
import React from 'react';
import { MapPin } from 'lucide-react';
import { coverageLine } from '../../lib/funnelLabels';
import { GOOGLE_MAPS_LINK_TEXT, googleMapsPointUrl } from '../../lib/googleMaps';
import type { FunnelProspectDetailInput } from '../../types/funnel.types';

/** El ícono, el texto de cobertura y, si mandó su ubicación, "Ver en mapa"; nada si no hay qué mostrar. */
export const FunnelCoverageLine: React.FC<FunnelProspectDetailInput> = ({ prospect }) => {
  const text = coverageLine({ prospect });
  if (!text) return null;
  const point = prospect.businessLocation;

  return (
    <span className="tw:flex tw:flex-wrap tw:items-center tw:gap-1">
      <MapPin size={12} aria-hidden="true" />
      {text}
      {point && (
        <>
          {' · '}
          <a href={googleMapsPointUrl({ point })} target="_blank" rel="noopener noreferrer" className="tw:text-accent tw:underline">
            {GOOGLE_MAPS_LINK_TEXT}
          </a>
        </>
      )}
    </span>
  );
};
