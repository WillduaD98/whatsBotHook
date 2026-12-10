// Sección "Cambios" de la pantalla "Cobertura": quién, cuándo y qué (los últimos 200, del más nuevo al más viejo).
import React from 'react';
import { localDateTime } from '../../lib/chatDates';
import type { CoverageChangesSectionProps } from '../../types/coverage.types';

/** Tabla del registro de cambios (o su error). */
export const CoverageChangesSection: React.FC<CoverageChangesSectionProps> = ({ changes }) => (
  <div className="stats-section">
    <div className="stats-section__title">Cambios</div>
    {changes.error && <div className="stats-error">{changes.error}</div>}
    <div className="stats-table__wrap" style={{ marginTop: '12px' }}>
      <table className="stats-table">
        <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th></tr></thead>
        <tbody>
          {changes.changes.map((change) => (
            <tr key={change.id}>
              <td>{localDateTime({ date: change.at })}</td>
              <td>{change.actor}</td>
              <td>{change.summary}</td>
            </tr>
          ))}
          {changes.changes.length === 0 && (
            <tr><td colSpan={3} style={{ textAlign: 'center', color: '#667' }}>Todavía no hay cambios</td></tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);
