// Tabla de conteo de la pantalla de Estadísticas: la misma para "Último estado" y "Última intención".
import React from 'react';
import type { StatsCountTableProps } from '../../types/stats.types';

/** Ancho fijo de la columna "Cantidad". */
const COUNT_COLUMN_STYLE: React.CSSProperties = { width: '140px' };

/** Una sección con su título y una fila por clave con su cantidad. */
export const StatsCountTable: React.FC<StatsCountTableProps> = ({ title, keyHeader, rows }) => (
  <div className="stats-section">
    <div className="stats-section__title">{title}</div>
    <table className="stats-table">
      <thead>
        <tr>
          <th>{keyHeader}</th>
          <th style={COUNT_COLUMN_STYLE}>Cantidad</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td>{row.label}</td>
            <td>{row.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
