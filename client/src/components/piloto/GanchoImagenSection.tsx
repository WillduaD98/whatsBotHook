// Sección "Imagen del gancho (prox_credito_gancho)" de la pantalla 🔥 Piloto: la imagen vigente y la subida de otra.
import React from 'react';
import { buildApiUrl } from '../../lib/api';
import type { GanchoImagenSectionProps } from '../../types/piloto.types';

/** Imagen vigente (o el aviso de que falta), el selector de archivo, "Subir" y el error. */
export const GanchoImagenSection: React.FC<GanchoImagenSectionProps> = ({ state }) => (
  <div className="stats-section">
    <div className="stats-section__title">Imagen del gancho (prox_credito_gancho)</div>
    <div className="stats-subtitle">Es el encabezado que lleva cada envío del gancho. Al subir una nueva, reemplaza a la anterior.</div>
    <div style={{ marginTop: '12px', display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
      {state.url ? (
        <img
          src={buildApiUrl({ path: state.url })}
          alt="Imagen actual del gancho"
          style={{ width: '220px', maxHeight: '220px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #ddd', cursor: 'pointer' }}
          onClick={() => window.open(buildApiUrl({ path: state.url ?? '' }), '_blank')}
        />
      ) : (
        <div className="stats-error" style={{ maxWidth: '220px' }}>Aún no hay imagen: sin ella no se puede mandar el gancho.</div>
      )}
      <div className="stats-filters" style={{ gridTemplateColumns: '1fr auto', flex: 1, minWidth: '260px' }}>
        <div className="stats-filter">
          <label className="stats-label">Nueva imagen (JPG o PNG, máx. 5 MB)</label>
          <input
            className="stats-input"
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              state.setFile(chosen ? { imagen: chosen } : null);
            }}
            disabled={state.uploading}
          />
        </div>
        <div className="stats-filter stats-filter--apply">
          <label className="stats-label" style={{ visibility: 'hidden' }}>Subir</label>
          <button className="stats-button stats-button--primary" onClick={state.upload} disabled={state.uploading || !state.file}>
            {state.uploading ? 'Subiendo...' : 'Subir'}
          </button>
        </div>
      </div>
    </div>
    {state.error && <div className="stats-error" style={{ marginTop: '12px' }}>{state.error}</div>}
  </div>
);
