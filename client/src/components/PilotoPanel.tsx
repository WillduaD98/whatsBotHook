// Pantalla 🔥 Piloto: imagen del encabezado de la plantilla prox_credito_gancho y citas de renovación que agenda el
// bot (spec-08: lee el DTO de cita con Zod; lo que ve el equipo es lo mismo). El estado vive en components/piloto/.
import React from 'react';
import type { AdminPanelProps } from '../types/api.types';
import { CitasSection } from './piloto/CitasSection';
import { GanchoImagenSection } from './piloto/GanchoImagenSection';
import { useCitasRenovacion } from './piloto/useCitasRenovacion';
import { useGanchoImagen } from './piloto/useGanchoImagen';

/** Encabezado con "Volver", la sección de la imagen del gancho y la de citas. */
export const PilotoPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const gancho = useGanchoImagen({ authToken, onUnauthorized });
  const citas = useCitasRenovacion({ authToken, onUnauthorized });
  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Piloto de renovación</div>
          <div className="stats-subtitle">Imagen del gancho y citas de renovación agendadas por el bot</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>
      <GanchoImagenSection state={gancho} />
      <CitasSection state={citas} />
    </div>
  );
};
