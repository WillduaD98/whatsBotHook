// Alta de una palabra de campaña desde el panel: lo que se escribe, el envío y el mensaje claro si el servidor la
// rechaza (corta, larga, con espacios o signos, reservada o duplicada). Al crearla limpia el campo y recarga la lista.
import { useState } from 'react';
import { CAMPAIGN_KEYWORD_CREATE_ERROR_MESSAGE, createCampaignKeyword } from '../../lib/campaign';
import type { CampaignKeywordCreation, UseCampaignKeywordCreationInput } from '../../types/campaign.types';

/** Formulario de alta: un envío a la vez; la validación la decide el servidor y su mensaje se muestra tal cual. */
export function useCampaignKeywordCreation(input: UseCampaignKeywordCreationInput): CampaignKeywordCreation {
  const { authToken, onUnauthorized, list } = input;
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [rejection, setRejection] = useState<string | null>(null);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    setRejection(null);
    try {
      const outcome = await createCampaignKeyword({ keyword: draft, authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      if (outcome.status === 'rejected') {
        setRejection(outcome.message);
        return;
      }
      setDraft('');
      await list.reload();
    } catch (e: unknown) {
      setRejection(e instanceof Error ? e.message : CAMPAIGN_KEYWORD_CREATE_ERROR_MESSAGE);
    } finally {
      setSaving(false);
    }
  };

  return { draft, setDraft, saving, rejection, submit };
}
