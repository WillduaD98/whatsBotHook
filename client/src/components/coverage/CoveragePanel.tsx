// Pantalla "Cobertura" (spec-10): estados → ciudades → zonas sobre un mapa de Google, y el registro de cambios. El
// bot todavía no la usa (lo conecta la tarea 2). Solo arma las piezas; el estado vive en los hooks de esta carpeta.
import React, { useState } from 'react';
import { readGoogleMapsKey } from '../../lib/googleMaps';
import type { AdminPanelProps } from '../../types/api.types';
import { CoverageAreasSection } from './CoverageAreasSection';
import { CoverageChangesSection } from './CoverageChangesSection';
import { CoverageMapSection } from './CoverageMapSection';
import { useCoverageAction } from './useCoverageAction';
import { useCoverageChanges } from './useCoverageChanges';
import { useCoverageTree } from './useCoverageTree';

/** Encabezado, estados y ciudades, el mapa de la ciudad elegida y los cambios. */
export const CoveragePanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const tree = useCoverageTree({ authToken, onUnauthorized });
  const changes = useCoverageChanges({ authToken, onUnauthorized });
  const action = useCoverageAction({ authToken, onUnauthorized, onDone: () => { tree.reload(); changes.reload(); } });
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const selectedCity = tree.tree.flatMap((state) => state.cities).find((city) => city.id === selectedCityId);
  const access = { authToken, onUnauthorized, action };

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Cobertura</div>
          <div className="stats-subtitle">Estados, ciudades y zonas donde atendemos</div>
        </div>
        <div className="stats-actions"><button className="stats-button" onClick={() => onNavigate('/')}>Volver</button></div>
      </div>
      {(tree.error || action.error) && <div className="stats-error">{action.error ?? tree.error}</div>}
      {tree.loading && <div className="stats-subtitle">Cargando…</div>}
      <CoverageAreasSection {...access} tree={tree.tree} selectedCityId={selectedCityId} onSelectCity={({ cityId }) => setSelectedCityId(cityId)} />
      {selectedCity && <CoverageMapSection {...access} city={selectedCity} apiKey={readGoogleMapsKey()} />}
      <CoverageChangesSection changes={changes} />
    </div>
  );
};
