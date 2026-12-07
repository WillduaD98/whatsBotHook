// Fila de un estado o una ciudad: su nombre (gris si está inactivo), renombrar y activar/desactivar.
import React, { useState } from 'react';
import { MAX_COVERAGE_NAME_LENGTH } from '../../lib/limits';
import type { CoverageAreaRowProps } from '../../types/coverage.types';

/** Nombre con sus botones; "Renombrar" abre el campo en la misma fila. */
export const CoverageAreaRow: React.FC<CoverageAreaRowProps> = ({ name, active, busy, onRename, onToggle, children }) => {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const save = () => {
    if (draftName.trim() && draftName.trim() !== name) onRename({ name: draftName.trim() });
    setEditing(false);
  };
  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', opacity: active ? 1 : 0.55 }}>
      {editing ? (
        <input className="stats-input" value={draftName} maxLength={MAX_COVERAGE_NAME_LENGTH} onChange={(e) => setDraftName(e.target.value)} />
      ) : (
        <strong>{name}</strong>
      )}
      {!active && <span className="stats-subtitle">(inactivo)</span>}
      {editing ? (
        <button className="stats-button" onClick={save} disabled={busy}>Guardar</button>
      ) : (
        <button className="stats-button" onClick={() => { setDraftName(name); setEditing(true); }} disabled={busy}>Renombrar</button>
      )}
      <button className="stats-button" onClick={onToggle} disabled={busy}>{active ? 'Desactivar' : 'Activar'}</button>
      {children}
    </div>
  );
};
