// Un estado con sus ciudades: renombrar y activar/desactivar cada uno, alta de ciudad y "Ver mapa" de cada ciudad.
import React from 'react';
import { createCoverageCity, updateCoverageCity, updateCoverageState } from '../../lib/coverage';
import type { CoverageStateCardProps } from '../../types/coverage.types';
import { CoverageAddNameForm } from './CoverageAddNameForm';
import { CoverageAreaRow } from './CoverageAreaRow';

/** Fila del estado, sus ciudades (la abierta en el mapa, resaltada) y el formulario de ciudad nueva. */
export const CoverageStateCard: React.FC<CoverageStateCardProps> = ({ state, authToken, action, selectedCityId, onSelectCity }) => (
  <div style={{ border: '1px solid #e6e8ee', borderRadius: '8px', padding: '10px', marginTop: '10px' }}>
    <CoverageAreaRow
      name={state.name}
      active={state.active}
      busy={action.busy}
      onRename={({ name }) => action.run({ request: () => updateCoverageState({ authToken, id: state.id, patch: { name } }) })}
      onToggle={() => action.run({ request: () => updateCoverageState({ authToken, id: state.id, patch: { active: !state.active } }) })}
    />
    <div style={{ marginLeft: '16px', marginTop: '8px', display: 'grid', gap: '6px' }}>
      {state.cities.map((city) => (
        <CoverageAreaRow
          key={city.id}
          name={city.name}
          active={city.active}
          busy={action.busy}
          onRename={({ name }) => action.run({ request: () => updateCoverageCity({ authToken, id: city.id, patch: { name } }) })}
          onToggle={() => action.run({ request: () => updateCoverageCity({ authToken, id: city.id, patch: { active: !city.active } }) })}
        >
          <button className="stats-button stats-button--primary" onClick={() => onSelectCity({ cityId: city.id })} disabled={selectedCityId === city.id}>
            {selectedCityId === city.id ? 'En el mapa' : `Ver mapa (${city.circles.length})`}
          </button>
        </CoverageAreaRow>
      ))}
      <CoverageAddNameForm
        placeholder={`Nueva ciudad en ${state.name}`}
        busy={action.busy}
        onAdd={({ name }) => action.run({ request: () => createCoverageCity({ authToken, stateId: state.id, name }) })}
      />
    </div>
  </div>
);
