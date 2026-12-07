// Formulario para agregar una palabra o frase de campaña (spec-13). Si el servidor la rechaza, muestra su mensaje claro
// (corta, larga, reservada o duplicada) debajo del campo.
import React from 'react';
import { CAMPAIGN_KEYWORD_MAX_LENGTH, CAMPAIGN_KEYWORD_MIN_LENGTH } from '../../lib/limits';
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
          placeholder="Nueva palabra o frase"
          maxLength={CAMPAIGN_KEYWORD_MAX_LENGTH}
          disabled={creation.saving}
        />
        <button className="stats-button" type="submit" disabled={creation.saving || creation.draft.trim() === ''}>
          {creation.saving ? 'Agregando…' : 'Agregar'}
        </button>
      </div>
      <div className="stats-subtitle" style={{ marginTop: '6px' }}>
        Una palabra o frase de hasta {CAMPAIGN_KEYWORD_MAX_LENGTH} caracteres, con al menos {CAMPAIGN_KEYWORD_MIN_LENGTH}{' '}
        letras o números. Cuenta solo si el mensaje completo es igual a la frase (sin importar acentos, mayúsculas, espacios
        ni signos).
      </div>
      {creation.rejection && <div className="stats-error" style={{ marginTop: '8px' }}>{creation.rejection}</div>}
    </form>
  );
};
