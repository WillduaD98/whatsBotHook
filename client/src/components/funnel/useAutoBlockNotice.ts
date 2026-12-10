// Estado del aviso de morosos detectados por el sistema (spec-35): lo pide una vez al abrir el Embudo, con la misma
// lectura discreta del aviso de limpieza (useQuietFetch): si falla no se muestra; si la sesión vence, `onUnauthorized`.
import { fetchAutoBlockNotice } from '../../lib/contactBlockActions';
import type { AutoBlockNoticeHookInput, AutoBlockNoticeState } from '../../types/contactBlock.types';
import { useQuietFetch } from '../ui/useQuietFetch';

/** El aviso, o `null` mientras carga o si falló. */
export function useAutoBlockNotice(input: AutoBlockNoticeHookInput): AutoBlockNoticeState {
  return useQuietFetch({ ...input, fetchOnce: fetchAutoBlockNotice });
}
