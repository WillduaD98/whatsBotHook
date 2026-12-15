// Una fila del catálogo de niveles (spec-55 E1): número, nombre, recompensa e imagen (o "Sin imagen", spec-55 E2), con
// "Editar", "Subir imagen"/"Cambiar imagen" y "Borrar" (pide confirmación). Al editar, la fila se vuelve el formulario.
import React, { useState } from 'react';
import { buildApiUrl } from '../../lib/api';
import { levelDeleteConfirmText, levelFormOf, LOYALTY_LEVEL_TEXTS } from '../../lib/loyaltyLevels';
import type { LevelRowActionsProps, LevelRowProps } from '../../types/loyaltyLevel.types';
import { LevelForm } from './LevelForm';

/** Las acciones de la fila; "Borrar" primero muestra la confirmación con su "Borrar" y "Cancelar". */
const LevelRowActions: React.FC<LevelRowActionsProps> = ({ level, state, onEdit }) => {
  const [confirming, setConfirming] = useState(false);
  if (confirming) {
    return (
      <div>
        <div>{levelDeleteConfirmText({ level })}</div>
        <button className="stats-button" disabled={state.saving} onClick={() => void state.remove({ number: level.number })}>
          {LOYALTY_LEVEL_TEXTS.remove}
        </button>
        <button className="stats-button" disabled={state.saving} onClick={() => setConfirming(false)}>{LOYALTY_LEVEL_TEXTS.cancel}</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      <button className="stats-button" disabled={state.saving} onClick={onEdit}>{LOYALTY_LEVEL_TEXTS.edit}</button>
      <label className="stats-button">
        {level.imageUrl ? LOYALTY_LEVEL_TEXTS.changeImage : LOYALTY_LEVEL_TEXTS.uploadImage}
        <input type="file" accept="image/jpeg,image/png" hidden disabled={state.saving}
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) void state.uploadImage({ number: level.number, imagen: chosen });
          }} />
      </label>
      <button className="stats-button" disabled={state.saving} onClick={() => setConfirming(true)}>{LOYALTY_LEVEL_TEXTS.remove}</button>
    </div>
  );
};

/** La fila con su imagen chica (o "Sin imagen") y sus acciones, o el formulario de "Editar". */
export const LevelRow: React.FC<LevelRowProps> = ({ level, state }) => {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <tr>
        <td colSpan={5}>
          <LevelForm initial={levelFormOf({ level })} isNew={false} saving={state.saving} onSave={state.update} onClose={() => setEditing(false)} />
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td>{level.number}</td>
      <td>{level.name}</td>
      <td>{level.reward || '—'}</td>
      <td>
        {level.imageUrl
          ? <img src={buildApiUrl({ path: level.imageUrl })} alt={`Imagen del nivel ${level.number}`} style={{ width: '64px', borderRadius: '6px' }} />
          : LOYALTY_LEVEL_TEXTS.noImage}
      </td>
      <td><LevelRowActions level={level} state={state} onEdit={() => setEditing(true)} /></td>
    </tr>
  );
};
