// Formulario de un nivel del catálogo (spec-55 E1): "Agregar nivel" (se escribe el número) o "Editar" (el número no
// cambia). Revisa lo escrito antes de mandarlo y se cierra solo si el servidor lo guardó.
import React, { useState } from 'react';
import { checkLevelForm, LOYALTY_LEVEL_TEXTS } from '../../lib/loyaltyLevels';
import { MAX_LOYALTY_LEVEL_NAME_LENGTH, MAX_LOYALTY_LEVEL_REWARD_LENGTH } from '../../lib/limits';
import type { LevelFormProps } from '../../types/loyaltyLevel.types';

/** Número, nombre y recompensa, el aviso de lo que hay que corregir, "Guardar" y "Cancelar". */
export const LevelForm: React.FC<LevelFormProps> = ({ initial, isNew, saving, onSave, onClose }) => {
  const [form, setForm] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    const check = checkLevelForm({ form });
    if (!check.ok) return setMessage(check.message);
    setMessage(null);
    if (await onSave(check.body)) onClose();
  };

  return (
    <div className="stats-filters" style={{ gridTemplateColumns: '120px 1fr 2fr auto auto' }}>
      <div className="stats-filter">
        <label className="stats-label">{LOYALTY_LEVEL_TEXTS.numberLabel}</label>
        <input className="stats-input" inputMode="numeric" value={form.number} disabled={!isNew || saving}
          onChange={(e) => setForm({ ...form, number: e.target.value })} />
      </div>
      <div className="stats-filter">
        <label className="stats-label">{LOYALTY_LEVEL_TEXTS.nameLabel}</label>
        <input className="stats-input" value={form.name} maxLength={MAX_LOYALTY_LEVEL_NAME_LENGTH} disabled={saving}
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="stats-filter">
        <label className="stats-label">{LOYALTY_LEVEL_TEXTS.rewardLabel}</label>
        <input className="stats-input" value={form.reward} maxLength={MAX_LOYALTY_LEVEL_REWARD_LENGTH} disabled={saving}
          onChange={(e) => setForm({ ...form, reward: e.target.value })} />
      </div>
      <button className="stats-button stats-button--primary" onClick={() => void save()} disabled={saving}>
        {LOYALTY_LEVEL_TEXTS.save}
      </button>
      <button className="stats-button" onClick={onClose} disabled={saving}>{LOYALTY_LEVEL_TEXTS.cancel}</button>
      {message && <div className="stats-error">{message}</div>}
    </div>
  );
};
