// Formulario para agregar una palabra de campaña. Si el servidor la rechaza, muestra su mensaje claro (corta, larga,
// con espacios o signos, reservada o duplicada) debajo del campo.
import React from 'react';
import type { CampaignKeywordFormProps } from '../../types/campaign.types';

/** Campo + botón "Agregar"; el estado y el envío viven en `useCampaignKeywordCreation`. */
export const CampaignKeywordForm: React.FC<CampaignKeywordFormProps> = ({ creation }) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void creation.submit();
  };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <input
          className="stats-input"
          value={creation.draft}
          onChange={(e) => creation.setDraft(e.target.value)}
          placeholder="Nueva palabra (p. ej. SURTIR)"
          disabled={creation.saving}
        />
        <button className="stats-button" type="submit" disabled={creation.saving || creation.draft.trim() === ''}>
          {creation.saving ? 'Agregando…' : 'Agregar'}
        </button>
      </div>
      <div className="stats-subtitle" style={{ marginTop: '6px' }}>
        Una sola palabra de 3 a 20 letras o números. Se guarda en mayúsculas y sin acentos.
      </div>
      {creation.rejection && <div className="stats-error" style={{ marginTop: '8px' }}>{creation.rejection}</div>}
    </form>
  );
};
