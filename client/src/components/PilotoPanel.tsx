// Pantalla 🔥 Piloto: catálogo de niveles del cliente, con la imagen de cada nivel que sale en su gancho de renovación
// (spec-55), y citas de renovación que agenda el bot (spec-08: lee el DTO de cita con Zod). El estado vive en
// components/piloto/.
import React from 'react';
import type { AdminPanelProps } from '../types/api.types';
import { CitasSection } from './piloto/CitasSection';
import { LevelsSection } from './piloto/LevelsSection';
import { useCitasRenovacion } from './piloto/useCitasRenovacion';
import { useLoyaltyLevels } from './piloto/useLoyaltyLevels';

/** Encabezado con "Volver", la sección de niveles (spec-55) y la de citas. */
export const PilotoPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const citas = useCitasRenovacion({ authToken, onUnauthorized });
  const levels = useLoyaltyLevels({ authToken, onUnauthorized });
  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Piloto de renovación</div>
          <div className="stats-subtitle">Niveles del cliente y citas de renovación agendadas por el bot</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>
      <LevelsSection state={levels} />
      <CitasSection state={citas} />
    </div>
  );
};
