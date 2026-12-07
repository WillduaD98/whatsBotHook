// Detalle por conversación de la pantalla de Estadísticas.
import React from 'react';
import type { StatsItemsTableProps } from '../../types/stats.types';

/** Una fila por conversación: número, verificación, último estado, última intención y última interacción. */
export const StatsItemsTable: React.FC<StatsItemsTableProps> = ({ items }) => (
  <div className="stats-section">
    <div className="stats-section__title">Detalle por prospecto</div>
    <div className="stats-table__wrap">
      <table className="stats-table">
        <thead>
          <tr>
            <th>waId</th>
            <th>Verificación</th>
            <th>Último estado</th>
            <th>Último intent</th>
            <th>Última interacción</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.waId}>
              <td>{item.waId}</td>
              <td>{item.verificationStatus}</td>
              <td>{item.lastStage}</td>
              <td>{item.lastIntent}</td>
              <td>{new Date(item.lastUserInteractionAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
