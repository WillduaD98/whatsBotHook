// Tarjetas de totales de la pantalla de Estadísticas.
import React from 'react';
import type { StatsCardsProps } from '../../types/stats.types';

/** Total de conversaciones del rango y cuántas siguen sin verificar. */
export const StatsCards: React.FC<StatsCardsProps> = ({ totals }) => (
  <div className="stats-cards">
    <div className="stats-card">
      <div className="stats-card__label">Total prospectos</div>
      <div className="stats-card__value">{totals.prospects}</div>
    </div>
    <div className="stats-card">
      <div className="stats-card__label">Sin verificar</div>
      <div className="stats-card__value">{totals.sinVerificar}</div>
    </div>
  </div>
);
