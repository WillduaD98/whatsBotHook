// Pantalla "Solicitudes por confirmar" (spec-12): prospectos que mandaron su solicitud completa y esperan que el equipo
// confirme el día de la visita. Solo arma las piezas; el estado vive en los hooks de esta carpeta y las llamadas en
// lib/prospect.
import React from 'react';
import { listTruncatedText } from '../../lib/prospect';
import type { AdminPanelProps } from '../../types/api.types';
import { PendingProspectList } from './PendingProspectList';
import { useNow } from './useNow';
import { usePendingProspects } from './usePendingProspects';

/** Encabezado, aviso de carga o error y la lista de solicitudes. */
export const ProspectsPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const list = usePendingProspects({ authToken, onUnauthorized });
  const now = useNow();
  const truncatedText = listTruncatedText({ shown: list.items.length, total: list.total });

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Solicitudes por confirmar</div>
          <div className="stats-subtitle">Confirma el día de la visita dentro de las 24 horas desde su último mensaje</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>
      {list.error && <div className="stats-error">{list.error}</div>}
      {list.loading && <div className="stats-subtitle">Cargando…</div>}
      {truncatedText && <div className="stats-subtitle">{truncatedText}</div>}
      <PendingProspectList list={list} now={now} authToken={authToken} onUnauthorized={onUnauthorized} />
    </div>
  );
};
