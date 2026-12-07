// Formulario para dar de alta un estado o una ciudad: un nombre y "Agregar".
import React, { useState } from 'react';
import { MAX_COVERAGE_NAME_LENGTH } from '../../lib/limits';
import type { CoverageAddNameFormProps } from '../../types/coverage.types';

/** Campo de nombre (hasta 60 caracteres) y botón; al agregar se limpia. */
export const CoverageAddNameForm: React.FC<CoverageAddNameFormProps> = ({ placeholder, busy, onAdd }) => {
  const [name, setName] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd({ name: name.trim() });
    setName('');
  };
  return (
    <form onSubmit={submit} style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
      <input
        className="stats-input"
        value={name}
        maxLength={MAX_COVERAGE_NAME_LENGTH}
        placeholder={placeholder}
        onChange={(e) => setName(e.target.value)}
        disabled={busy}
      />
      <button className="stats-button" type="submit" disabled={busy || !name.trim()}>Agregar</button>
    </form>
  );
};
