// Panel de créditos: carga del catálogo por CSV (con las columnas opcionales del piloto) y búsqueda por número de
// crédito. Solo arma las secciones; el estado vive en useCreditSearch/useCreditUpload y las llamadas en lib/credit.
import React from 'react';
import { CreditsCsvUpload } from './credits/CreditsCsvUpload';
import { CreditsSearchSection } from './credits/CreditsSearchSection';
import { useCreditSearch } from './credits/useCreditSearch';
import { useCreditUpload } from './credits/useCreditUpload';
import type { AdminPanelProps } from '../types/api.types';

/** Carga el catálogo de créditos por CSV y lista/busca los créditos cargados. */
export const CreditsAdminPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const search = useCreditSearch({ authToken, onUnauthorized });
  // Al terminar una carga se repite la búsqueda que está escrita, para ver los créditos recién cargados.
  const upload = useCreditUpload({
    authToken,
    onUnauthorized,
    onUploaded: () => search.runSearch({ numeroCredito: search.query })
  });

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Créditos</div>
          <div className="stats-subtitle">Cargar catálogo de créditos (CSV) y buscar por número</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>

      <CreditsCsvUpload upload={upload} />
      <CreditsSearchSection search={search} />
    </div>
  );
};
