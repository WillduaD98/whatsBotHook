// Una acción del chat del panel con sus avisos de siempre (`alert`): cambiar la etapa o el estado de verificación y
// mandar un texto. Movido de ChatWindow.tsx (spec-08 1c): mismos avisos que antes.
import type { ChatActionInput } from '../types/chat.types';

/**
 * Hace la llamada y devuelve sus datos. 401 → `onUnauthorized`. Si no hubo conexión (`fetch` falla con TypeError) →
 * aviso de conexión; si el servidor respondió con error o con otra forma → aviso del servidor. En esos casos devuelve
 * `undefined`.
 */
export async function runChatAction<TData>(input: ChatActionInput<TData>): Promise<{ data: TData } | undefined> {
  try {
    const outcome = await input.request();
    if (outcome.status === 'unauthorized') {
      input.onUnauthorized();
      return undefined;
    }
    return { data: outcome.data };
  } catch (error) {
    alert(error instanceof TypeError ? input.connectionErrorMessage : input.serverErrorMessage);
    return undefined;
  }
}
