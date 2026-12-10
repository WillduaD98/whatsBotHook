// Estado del aviso de la limpieza de prospectos inactivos (spec-34): lo pide una vez al abrir el Embudo, con la lectura
// discreta de los avisos (useQuietFetch): si falla no muestra nada (el aviso no debe estorbar al tablero); si la sesión
// vence (401), avisa con `onUnauthorized`.
import { fetchFunnelPurgePreview } from '../../lib/funnelPurge';
import type { FunnelPurgePreviewHookInput, FunnelPurgePreviewState } from '../../types/funnelPurge.types';
import { useQuietFetch } from '../ui/useQuietFetch';

/** El conteo del aviso, o `null` mientras carga o si falló. */
export function useFunnelPurgePreview(input: FunnelPurgePreviewHookInput): FunnelPurgePreviewState {
  return useQuietFetch({ ...input, fetchOnce: fetchFunnelPurgePreview });
}
