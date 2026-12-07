// Sección del mapa de la ciudad elegida: buscador de colonias, mapa con sus zonas y el editor. Sin clave de Google, un
// aviso claro en lugar del mapa (la pantalla no se rompe).
import { APIProvider } from '@vis.gl/react-google-maps';
import React from 'react';
import { COVERAGE_KIND_OPTIONS, kindStyle } from '../../lib/coverage';
import type { CoverageMapSectionProps } from '../../types/coverage.types';
import { CircleEditor } from './CircleEditor';
import { CoverageMap } from './CoverageMap';
import { PlaceSearch } from './PlaceSearch';
import { useCircleDraft } from './useCircleDraft';

/** Leyenda de colores de las zonas. */
const KindLegend: React.FC = () => (
  <div className="stats-subtitle" style={{ display: 'flex', gap: '12px' }}>
    {COVERAGE_KIND_OPTIONS.map((kind) => (
      <span key={kind} style={{ color: kindStyle({ kind }).color }}>● {kindStyle({ kind }).label}</span>
    ))}
  </div>
);

/** Mapa de la ciudad con sus zonas, o el aviso si falta la clave de Google. */
export const CoverageMapSection: React.FC<CoverageMapSectionProps> = ({ city, apiKey, authToken, action }) => {
  const draft = useCircleDraft({ authToken, cityId: city.id, action });
  return (
    <div className="stats-section">
      <div className="stats-section__title">Zonas de {city.name}</div>
      {!apiKey ? (
        <div className="stats-error">Falta la clave de Google Maps (VITE_GOOGLE_MAPS_API_KEY): pídesela a quien administra el panel.</div>
      ) : (
        <APIProvider apiKey={apiKey} disableUsageAttribution>
          <KindLegend />
          <PlaceSearch draft={draft} />
          <CoverageMap key={city.id} city={city} draft={draft} />
          <CircleEditor draft={draft} busy={action.busy} />
        </APIProvider>
      )}
    </div>
  );
};
