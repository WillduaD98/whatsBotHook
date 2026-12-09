// Estado del aviso de la limpieza de prospectos inactivos (spec-34): lo pide una vez al abrir el Embudo. Si falla, no
// muestra nada (el aviso no debe estorbar al tablero); si la sesión vence (401), avisa con `onUnauthorized`.
import { useEffect, useState } from 'react';
import { fetchFunnelPurgePreview } from '../../lib/funnelPurge';
import type { FunnelPurgePreviewHookInput, FunnelPurgePreviewState } from '../../types/funnelPurge.types';

/** El conteo del aviso, o `null` mientras carga o si falló. */
export function useFunnelPurgePreview(input: FunnelPurgePreviewHookInput): FunnelPurgePreviewState {
  const { authToken, onUnauthorized } = input;
  const [preview, setPreview] = useState<FunnelPurgePreviewState>(null);

  useEffect(() => {
    let active = true;
    fetchFunnelPurgePreview({ authToken })
      .then((outcome) => {
        if (!active) return;
        if (outcome.status === 'unauthorized') {
          onUnauthorized();
          return;
        }
        setPreview(outcome.data);
      })
      .catch(() => {
        if (active) setPreview(null);
      });
    return () => {
      active = false;
    };
  }, [authToken, onUnauthorized]);

  return preview;
}
