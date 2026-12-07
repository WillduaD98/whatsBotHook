// Sección "Estados y ciudades" de la pantalla "Cobertura": alta de estado y cada estado con sus ciudades.
import React from 'react';
import { createCoverageState } from '../../lib/coverage';
import { MAX_ACTIVE_COVERAGE_CITIES_PER_STATE, MAX_ACTIVE_COVERAGE_STATES } from '../../lib/limits';
import type { CoverageAreasSectionProps } from '../../types/coverage.types';
import { CoverageAddNameForm } from './CoverageAddNameForm';
import { CoverageStateCard } from './CoverageStateCard';

/** Los estados (vacío al empezar: se dan de alta aquí, WD) con el tope de activos explicado. */
export const CoverageAreasSection: React.FC<CoverageAreasSectionProps> = ({ tree, ...props }) => (
  <div className="stats-section">
    <div className="stats-section__title">Estados y ciudades</div>
    <div className="stats-subtitle">
      Hasta {MAX_ACTIVE_COVERAGE_STATES} estados activos y {MAX_ACTIVE_COVERAGE_CITIES_PER_STATE} ciudades activas por estado
      (la lista de WhatsApp acepta 10 opciones y una es "Otro"). Nada se borra: se desactiva.
    </div>
    <CoverageAddNameForm
      placeholder="Nuevo estado"
      busy={props.action.busy}
      onAdd={({ name }) => props.action.run({ request: () => createCoverageState({ authToken: props.authToken, name }) })}
    />
    {tree.length === 0 && <div className="stats-subtitle" style={{ marginTop: '10px' }}>Todavía no hay estados.</div>}
    {tree.map((state) => <CoverageStateCard key={state.id} state={state} {...props} />)}
  </div>
);
