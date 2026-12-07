// Editor de la zona en edición: nombre, tipo y radio; guardar, cancelar y activar/desactivar (si ya existe). Sin zona
// en edición, el botón "Nueva zona".
import React from 'react';
import { COVERAGE_KIND_OPTIONS, kindStyle } from '../../lib/coverage';
import { COVERAGE_MAX_RADIUS_METERS, COVERAGE_MIN_RADIUS_METERS, MAX_COVERAGE_NAME_LENGTH } from '../../lib/limits';
import type { CircleEditorProps } from '../../types/coverage.types';

/** Formulario de la zona (o "Nueva zona"). Sin centro todavía → pide el clic en el mapa. */
export const CircleEditor: React.FC<CircleEditorProps> = ({ draft, busy }) => {
  const current = draft.draft;
  if (!current) return <button className="stats-button stats-button--primary" onClick={draft.startNew}>Nueva zona</button>;
  const canSave = Boolean(current.center && current.name.trim()) && !busy;
  return (
    <div className="stats-filters" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginTop: '10px' }}>
      {!current.center && <div className="stats-subtitle">Haz clic en el mapa para poner el centro de la zona.</div>}
      <input className="stats-input" placeholder="Nombre (colonia o ciudad completa)" value={current.name} maxLength={MAX_COVERAGE_NAME_LENGTH}
        onChange={(e) => draft.update({ name: e.target.value })} disabled={busy} />
      <select className="stats-input" value={current.kind} disabled={busy}
        onChange={(e) => draft.update({ kind: COVERAGE_KIND_OPTIONS.find((kind) => kind === e.target.value) ?? current.kind })}>
        {COVERAGE_KIND_OPTIONS.map((kind) => <option key={kind} value={kind}>{kindStyle({ kind }).label}</option>)}
      </select>
      <input className="stats-input" type="number" min={COVERAGE_MIN_RADIUS_METERS} max={COVERAGE_MAX_RADIUS_METERS}
        value={Math.round(current.radiusMeters)} onChange={(e) => draft.update({ radiusMeters: Number(e.target.value) })} disabled={busy} />
      <button className="stats-button stats-button--primary" onClick={draft.save} disabled={!canSave}>Guardar</button>
      <button className="stats-button" onClick={draft.cancel} disabled={busy}>Cancelar</button>
      {current.id && (
        <button className="stats-button" onClick={draft.toggleActive} disabled={busy}>{current.active ? 'Desactivar' : 'Activar'}</button>
      )}
    </div>
  );
};
