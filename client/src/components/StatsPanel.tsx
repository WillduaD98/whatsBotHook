// Pantalla "Estadísticas" del panel: conversaciones del rango por último estado, última intención y su detalle. Solo
// arma las piezas; el estado vive en stats/useProspectStats y la llamada en lib/stats (spec-12: corregida completa).
import React from 'react';
import type { AdminPanelProps } from '../types/api.types';
import { StatsCards } from './stats/StatsCards';
import { StatsCountTable } from './stats/StatsCountTable';
import { StatsFilters } from './stats/StatsFilters';
import { StatsItemsTable } from './stats/StatsItemsTable';
import { useProspectStats } from './stats/useProspectStats';

/** Estadísticas de WhatsApp: filtros de fecha, totales, conteos y detalle. */
export const StatsPanel: React.FC<AdminPanelProps> = ({ onNavigate, authToken, onUnauthorized }) => {
  const stats = useProspectStats({ authToken, onUnauthorized });
  const { data } = stats;

  return (
    <div className="stats-panel">
      <div className="stats-header">
        <div>
          <div className="stats-title">Estadísticas WhatsApp</div>
          <div className="stats-subtitle">Conversaciones por estado e intención</div>
        </div>
        <div className="stats-actions">
          <button className="stats-button" onClick={() => onNavigate('/')}>Volver</button>
        </div>
      </div>
      <StatsFilters stats={stats} />
      {stats.error && <div className="stats-error">{stats.error}</div>}
      {data && (
        <>
          <StatsCards totals={data.totals} />
          <StatsCountTable title="Último estado registrado" keyHeader="Estado" rows={data.counts.byLastStage} />
          <StatsCountTable title="Sub-estado (última intención)" keyHeader="Intent" rows={data.counts.byLastIntent} />
          <StatsItemsTable items={data.items} truncated={data.itemsTruncated} />
        </>
      )}
    </div>
  );
};
