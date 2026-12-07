// Ventana "📹 Video comprobante": elegir el video (MP4/3GP) y mandar la plantilla ejemplo_comprobante_pago al chat.
import React from 'react';
import type { ProofVideoModalProps } from '../../types/chat.types';
import { MODAL_INPUT_STYLE } from '../../lib/modalStyles';
import { ModalActions, ModalShell } from './ModalShell';

/** A quién se manda, el selector del video, el elegido y el error. */
export const ProofVideoModal: React.FC<ProofVideoModalProps> = ({ waId, state }) => (
  <ModalShell title="📹 Video: cómo hacer válido el comprobante (plantilla)" busy={state.sending} onClose={state.close}>
    <div style={{ marginTop: '10px' }}>
      <div style={{ marginBottom: '8px', color: '#576071', fontSize: '0.9em' }}>Se enviará el video a: {waId}</div>
      <input
        type="file"
        accept="video/mp4,video/3gpp"
        onChange={(e) => state.setVideo(e.target.files?.[0] || null)}
        disabled={state.sending}
        style={MODAL_INPUT_STYLE}
      />
      {state.video && <div style={{ marginTop: '8px', color: '#576071', fontSize: '0.9em' }}>Seleccionado: {state.video.name}</div>}
      {state.error && <div style={{ marginTop: '8px', color: '#b00020', fontSize: '0.9em' }}>{state.error}</div>}
    </div>
    <ModalActions sending={state.sending} sendDisabled={state.sending || !state.video} onCancel={state.close} onSend={state.send} />
  </ModalShell>
);
