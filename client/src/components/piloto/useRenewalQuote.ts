// Cotización de "Capturar crédito nuevo" (spec-55 E3b-3): pide al servidor la cuota y el primer pago cuando los
// términos están completos y se dejó de escribir `RENEWAL_QUOTE_DEBOUNCE_MS`, nunca por tecla. Una petición a la vez
// (`useApiRequest`); si cambian los términos mientras va una, se pide de nuevo al terminar. Una respuesta de términos
// que ya cambiaron no se muestra. Un rechazo (429 incluido) deja su texto y nada se queda esperando.
import { useEffect, useRef, useState } from 'react';
import { RENEWAL_QUOTE_DEBOUNCE_MS } from '../../lib/limits';
import { RENEWAL_QUOTE_ERROR_MESSAGE, fetchRenewalQuote } from '../../lib/renewalCapture';
import type { RenewalQuoteDto, RenewalQuoteHookInput, RenewalQuoteState } from '../../types/piloto.types';
import { useApiRequest } from '../ui/useApiRequest';

/** La cotización de los términos de ahora (o `null` mientras no llega) y el error de la última petición. */
export function useRenewalQuote(input: RenewalQuoteHookInput): RenewalQuoteState {
  const { authToken, onUnauthorized, id, terms } = input;
  const request = useApiRequest<RenewalQuoteDto>({ onUnauthorized, errorMessage: RENEWAL_QUOTE_ERROR_MESSAGE });
  const { busy, error, reset } = request;
  const [quote, setQuote] = useState<RenewalQuoteDto | null>(null);
  const key = id && terms ? JSON.stringify({ id, ...terms }) : null;
  const currentKey = useRef(key);
  const requestedKey = useRef<string | null>(null);
  const run = useRef(request.run);

  useEffect(() => {
    run.current = request.run;
  });

  useEffect(() => {
    currentKey.current = key;
    requestedKey.current = null;
    setQuote(null);
    reset();
  }, [key, reset]);

  useEffect(() => {
    if (!id || !terms || !key || busy || requestedKey.current === key) return;
    const timer = window.setTimeout(() => {
      requestedKey.current = key;
      void run.current({ request: () => fetchRenewalQuote({ authToken, id, terms }) }).then((data) => {
        if (currentKey.current === key) setQuote(data);
      });
    }, RENEWAL_QUOTE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [authToken, id, terms, key, busy]);

  return { quote, error };
}
