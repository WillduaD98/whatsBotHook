// Buscador de colonias (Places API New, `PlaceAutocompleteElement`, filtrado a México; WD decisión 2). La ubicación
// que devuelve Google SOLO mueve el mapa: nunca se guarda ni se manda al servidor (regla de 30 días, WD decisión 3).
// De Google solo se guarda el `place_id` en la zona en edición.
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import React, { useEffect, useRef } from 'react';
import { MAP_ZOOM } from '../../lib/coverage';
import type { PlaceSearchProps } from '../../types/coverage.types';

/** Campo de búsqueda de Google montado en este contenedor. */
export const PlaceSearch: React.FC<PlaceSearchProps> = ({ draft }) => {
  const map = useMap();
  const places = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const { update } = draft;

  useEffect(() => {
    const container = containerRef.current;
    if (!places || !container) return undefined;
    const element = new places.PlaceAutocompleteElement({ includedRegionCodes: ['mx'] });
    const onSelect = async (event: google.maps.places.PlacePredictionSelectEvent) => {
      const place = event.placePrediction.toPlace();
      await place.fetchFields({ fields: ['location', 'id'] });
      if (place.location && map) {
        map.panTo(place.location);
        map.setZoom(MAP_ZOOM.place);
      }
      update({ googlePlaceId: place.id });
    };
    const listener = (event: google.maps.places.PlacePredictionSelectEvent) => void onSelect(event);
    element.addEventListener('gmp-select', listener);
    container.appendChild(element);
    return () => {
      element.removeEventListener('gmp-select', listener);
      element.remove();
    };
  }, [places, map, update]);

  return <div ref={containerRef} style={{ maxWidth: '420px' }} />;
};
