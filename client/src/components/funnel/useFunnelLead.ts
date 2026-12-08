// Estado de la ficha "Detalles del contacto": la pide al abrirla (por la persona del embudo o por su conversación),
// la reemplaza con la que regresa "Mover a…" y la vuelve a pedir después de "Atendido".
import { useCallback, useEffect, useState } from 'react';
import { fetchFunnelContact, FUNNEL_LEAD_ERROR_MESSAGE } from '../../lib/funnel';
import type { FunnelLeadDetailDto, FunnelLeadDetailInput, FunnelLeadHookInput, FunnelLeadState } from '../../types/funnel.types';

/** La ficha de `target` (nada si no hay ficha abierta); si la sesión vence (401) avisa con `onUnauthorized`. */
export function useFunnelLead(input: FunnelLeadHookInput): FunnelLeadState {
  const { authToken, onUnauthorized, target } = input;
  const [detail, setDetail] = useState<FunnelLeadDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  // Otra ficha (o ninguna): se borra la anterior; al volver a pedir la misma, se queda a la vista mientras llega.
  useEffect(() => setDetail(null), [target]);

  useEffect(() => {
    setError(null);
    if (!target) return;
    let current = true;
    fetchFunnelContact({ authToken, target })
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
  }, [authToken, onUnauthorized, target, version]);

  const replace = useCallback((change: FunnelLeadDetailInput) => setDetail(change.detail), []);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  return { detail, error, replace, reload };
}
