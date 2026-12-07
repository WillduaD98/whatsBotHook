// Ventana "📹 Video comprobante": el video elegido y el envío de la plantilla ejemplo_comprobante_pago al chat.
import { useState } from 'react';
import { sendProofVideo } from '../../lib/message';
import type { ChatSenderInput, ProofVideoState } from '../../types/chat.types';
import { useSendModal } from './useSendModal';

/** Sin video → "Selecciona el video (MP4, máx. 16MB)"; al mandarlo, el video elegido se limpia. */
export function useProofVideo(input: ChatSenderInput): ProofVideoState {
  const { conversation, authToken, onUnauthorized, onSent } = input;
  const [video, setVideo] = useState<File | null>(null);
  const modal = useSendModal({
    onUnauthorized,
    onSent,
    fallbackErrorMessage: 'Error al enviar el video del comprobante',
    onDone: () => setVideo(null),
    prepare: () =>
      video
        ? { ok: true, request: () => sendProofVideo({ authToken, waId: conversation.waId, video }) }
        : { ok: false, message: 'Selecciona el video (MP4, máx. 16MB)' }
  });
  return { ...modal, video, setVideo };
}
