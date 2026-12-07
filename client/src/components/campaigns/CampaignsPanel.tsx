// Pantalla "Campañas" (spec-06 E2): las palabras que manda la publicidad de Meta, cuántos prospectos trajo cada una,
// el alta de palabras nuevas y activar/desactivar. Solo arma las piezas; el estado vive en los hooks de esta carpeta
// y las llamadas en lib/campaign. La ruta y el enlace del menú se agregan en E3.
import React from 'react';
import type { AdminPanelProps } from '../../types/api.types';
import { CampaignKeywordForm } from './CampaignKeywordForm';
import { CampaignKeywordsTable } from './CampaignKeywordsTable';
import { useCampaignKeywordCreation } from './useCampaignKeywordCreation';
import { useCampaignKeywordList } from './useCampaignKeywordList';
import { useCampaignKeywordToggle } from './useCampaignKeywordToggle';

/** Catálogo de palabras de campaña: el bot usa las activas sin necesidad de desplegar. */
export const CampaignsPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const list = useCampaignKeywordList({ authToken, onUnauthorized });
  const creation = useCampaignKeywordCreation({ authToken, onUnauthorized, list });
  const toggle = useCampaignKeywordToggle({ authToken, onUnauthorized, list });

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Campañas</div>
          <div className="stats-subtitle">Palabras que manda la publicidad y cuántos prospectos trajo cada una</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>

      <div className="stats-section">
        <CampaignKeywordForm creation={creation} />
        {list.error && <div className="stats-error" style={{ marginTop: '12px' }}>{list.error}</div>}
        {list.loading && <div className="stats-subtitle" style={{ marginTop: '12px' }}>Cargando…</div>}
        <CampaignKeywordsTable items={list.items} toggle={toggle} />
      </div>
    </div>
  );
};
