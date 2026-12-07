// Filtros de la pantalla de Estadísticas: fecha inicial, fecha final y "Aplicar".
import React from 'react';
import type { StatsFiltersProps } from '../../types/stats.types';

/** Las dos fechas del rango y el botón que las aplica (se pide al servidor al aplicar). */
export const StatsFilters: React.FC<StatsFiltersProps> = ({ stats }) => (
  <div className="stats-filters">
    <div className="stats-filter">
      <label className="stats-label">Fecha inicial</label>
      <input
        className="stats-input"
        type="date"
        value={stats.draft.from}
        onChange={(e) => stats.setDraft({ ...stats.draft, from: e.target.value })}
      />
    </div>
    <div className="stats-filter">
      <label className="stats-label">Fecha final</label>
      <input
        className="stats-input"
        type="date"
        value={stats.draft.to}
        onChange={(e) => stats.setDraft({ ...stats.draft, to: e.target.value })}
      />
    </div>
    <div className="stats-filter stats-filter--apply">
      <button className="stats-button stats-button--primary" onClick={stats.apply} disabled={stats.loading}>
        {stats.loading ? 'Cargando...' : 'Aplicar'}
      </button>
    </div>
  </div>
);
