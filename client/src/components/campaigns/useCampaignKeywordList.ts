// Estado de la lista de palabras de campaña del panel: carga desde el servidor al abrir, resultados y error.
import { useCallback, useEffect, useState } from 'react';
import { CAMPAIGN_KEYWORD_LIST_ERROR_MESSAGE, fetchCampaignKeywords } from '../../lib/campaign';
import type { ApiAccessInput } from '../../types/api.types';
import type { CampaignKeywordDto, CampaignKeywordList } from '../../types/campaign.types';

/** Catálogo de palabras con su estado; si la sesión vence (401) avisa con `onUnauthorized`. */
export function useCampaignKeywordList(input: ApiAccessInput): CampaignKeywordList {
  const { authToken, onUnauthorized } = input;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<CampaignKeywordDto[]>([]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const outcome = await fetchCampaignKeywords({ authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setItems(outcome.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : CAMPAIGN_KEYWORD_LIST_ERROR_MESSAGE);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { loading, error, setError, items, reload };
}
