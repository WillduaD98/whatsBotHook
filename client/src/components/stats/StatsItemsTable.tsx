// Detalle por conversación de la pantalla de Estadísticas. Si el servidor lo recortó, lo dice arriba (spec-49).
import React from 'react';
import { MAX_STATS_ITEMS } from '../../lib/limits';
import type { StatsItemsTableProps } from '../../types/stats.types';

/** Aviso cuando el detalle no trae todas (texto aprobado por WD, spec-49). */
const TRUNCATED_NOTICE = `Mostrando las ${MAX_STATS_ITEMS} más recientes`;

/**
 * Una fila por conversación: número, verificación, último estado, última intención y última interacción. Recortado →
 * el aviso de las más recientes.
 */
export const StatsItemsTable: React.FC<StatsItemsTableProps> = ({ items, truncated }) => (
  <div className="stats-section">
    <div className="stats-section__title">Detalle por prospecto</div>
    {truncated && <div className="stats-subtitle">{TRUNCATED_NOTICE}</div>}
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
