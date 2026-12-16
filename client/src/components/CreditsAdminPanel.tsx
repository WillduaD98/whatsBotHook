// Panel de créditos: carga del catálogo por CSV (con las columnas opcionales del piloto) y búsqueda por número de
// crédito. Solo arma las secciones y guarda el archivo elegido; el resto del estado vive en
// useCreditSearch/useCreditUpload/useCreditPreview y las llamadas en lib/credit.
import React, { useState } from 'react';
import { CreditsCsvUpload } from './credits/CreditsCsvUpload';
import { CreditsSearchSection } from './credits/CreditsSearchSection';
import { useCreditSearch } from './credits/useCreditSearch';
import { useCreditPreview } from './credits/useCreditPreview';
import { useCreditUpload } from './credits/useCreditUpload';
import type { AdminPanelProps } from '../types/api.types';

/** Carga el catálogo de créditos por CSV y lista/busca los créditos cargados. */
export const CreditsAdminPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const search = useCreditSearch({ authToken, onUnauthorized });
  // El archivo elegido lo comparten la vista previa y la carga (el navegador lo conserva; spec-56).
  const [file, setFile] = useState<File | null>(null);
  const preview = useCreditPreview({ authToken, onUnauthorized, file });
  // Con vista previa del archivo, la carga es "Aplicar". Al terminar se repite la búsqueda que está escrita, para ver
  // los créditos recién cargados.
  const upload = useCreditUpload({
    authToken,
    onUnauthorized,
    file,
    setFile,
    applying: preview.preview !== null,
    confirmaciones: preview.confirmaciones,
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

      <CreditsCsvUpload upload={upload} preview={preview} />
      <CreditsSearchSection search={search} />
    </div>
  );
};
