// Sección "Niveles del cliente" de la pantalla 🔥 Piloto (spec-55 E1): el catálogo de niveles con su imagen, el aviso
// de que el disco se borra en cada actualización, "Agregar nivel" y la tabla. Textos aprobados por WD (lib/).
import React, { useState } from 'react';
import { EMPTY_LEVEL_FORM, LOYALTY_LEVEL_TEXTS } from '../../lib/loyaltyLevels';
import type { LevelsSectionProps } from '../../types/loyaltyLevel.types';
import { LevelForm } from './LevelForm';
import { LevelRow } from './LevelRow';

/** Título, explicación, aviso del disco, error, "Agregar nivel" (o su formulario) y la tabla (o "Aún no hay niveles."). */
export const LevelsSection: React.FC<LevelsSectionProps> = ({ state }) => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="stats-section">
      <div className="stats-section__title">{LOYALTY_LEVEL_TEXTS.title}</div>
      <div className="stats-subtitle">{LOYALTY_LEVEL_TEXTS.subtitle}</div>
      <div className="stats-subtitle">{LOYALTY_LEVEL_TEXTS.diskNotice}</div>
      {state.error && <div className="stats-error" style={{ marginTop: '12px' }}>{state.error}</div>}
      <div style={{ marginTop: '12px' }}>
        {adding ? (
          <LevelForm initial={EMPTY_LEVEL_FORM} isNew saving={state.saving} onSave={state.create} onClose={() => setAdding(false)} />
        ) : (
          <button className="stats-button stats-button--primary" disabled={state.saving} onClick={() => setAdding(true)}>
            {LOYALTY_LEVEL_TEXTS.add}
          </button>
        )}
      </div>
      {!state.loading && state.levels.length === 0 ? (
        <div className="stats-subtitle" style={{ marginTop: '12px' }}>{LOYALTY_LEVEL_TEXTS.empty}</div>
      ) : (
        <table className="stats-table" style={{ marginTop: '12px' }}>
          <thead>
            <tr>
              {LOYALTY_LEVEL_TEXTS.columns.map((column) => <th key={column}>{column}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {state.levels.map((level) => <LevelRow key={level.number} level={level} state={state} />)}
          </tbody>
        </table>
      )}
    </div>
  );
};
