// Activar/desactivar una palabra de campaña desde el panel (no se borran): cambia una a la vez y recarga la lista.
import { useState } from 'react';
import { CAMPAIGN_KEYWORD_UPDATE_ERROR_MESSAGE, setCampaignKeywordActive } from '../../lib/campaign';
import type { CampaignKeywordDto, CampaignKeywordToggle, UseCampaignKeywordToggleInput } from '../../types/campaign.types';

/** Cambia la palabra al estado contrario del que tiene; mientras tanto su botón queda deshabilitado. */
export function useCampaignKeywordToggle(input: UseCampaignKeywordToggleInput): CampaignKeywordToggle {
  const { authToken, onUnauthorized, list } = input;
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const toggle = async (keyword: CampaignKeywordDto) => {
    if (updatingId) return;
    setUpdatingId(keyword.id);
    list.setError(null);
    try {
      const outcome = await setCampaignKeywordActive({ id: keyword.id, active: !keyword.active, authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      await list.reload();
    } catch (e: unknown) {
      list.setError(e instanceof Error ? e.message : CAMPAIGN_KEYWORD_UPDATE_ERROR_MESSAGE);
    } finally {
      setUpdatingId(null);
    }
  };

  return { updatingId, toggle };
}
