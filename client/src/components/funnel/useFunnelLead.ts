// Estado de la ficha de una persona del embudo: la pide al abrirla y la reemplaza con la que regresa "Mover a…".
import { useCallback, useEffect, useState } from 'react';
import { fetchFunnelLead, FUNNEL_LEAD_ERROR_MESSAGE } from '../../lib/funnel';
import type { FunnelLeadDetailDto, FunnelLeadDetailInput, FunnelLeadHookInput, FunnelLeadState } from '../../types/funnel.types';

/** La ficha de `leadId` (nada si no hay ficha abierta); si la sesión vence (401) avisa con `onUnauthorized`. */
export function useFunnelLead(input: FunnelLeadHookInput): FunnelLeadState {
  const { authToken, onUnauthorized, leadId } = input;
  const [detail, setDetail] = useState<FunnelLeadDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    if (!leadId) return;
    let current = true;
    fetchFunnelLead({ authToken, leadId })
      .then((outcome) => {
        if (!current) return;
        if (outcome.status === 'unauthorized') onUnauthorized();
        else setDetail(outcome.data);
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e.message : FUNNEL_LEAD_ERROR_MESSAGE);
      });
    return () => {
      current = false;
    };
  }, [authToken, onUnauthorized, leadId]);

  const replace = useCallback((change: FunnelLeadDetailInput) => setDetail(change.detail), []);

  return { detail, error, replace };
}
