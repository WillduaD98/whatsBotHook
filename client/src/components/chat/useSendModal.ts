// Estado común de las ventanas del chat que mandan una plantilla (video de ejemplo del comprobante y recordatorio de
// pago): abierta/cerrada, enviando y el error que se muestra dentro de la ventana.
import { useState } from 'react';
import type { SendModalInput, SendModalState } from '../../types/chat.types';

/**
 * Abre la ventana limpiando el error; no se cierra con un clic afuera mientras manda. Al mandar: si falta algo,
 * muestra su mensaje; si sale bien, entrega el mensaje enviado y cierra; si falla, muestra el mensaje del servidor
 * (o `fallbackErrorMessage`). 401 → `onUnauthorized`.
 */
export function useSendModal(input: SendModalInput): SendModalState {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (sending) return;
    const prepared = input.prepare();
    if (!prepared.ok) {
      setError(prepared.message);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const outcome = await prepared.request();
      if (outcome.status === 'unauthorized') return input.onUnauthorized();
      input.onSent(outcome.data);
      input.onDone?.();
      setOpen(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : input.fallbackErrorMessage);
    } finally {
      setSending(false);
    }
  };

  const openModal = () => {
    setError(null);
    setOpen(true);
  };
  return { open, sending, error, openModal, close: () => setOpen(false), send };
}
