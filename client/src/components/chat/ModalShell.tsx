// Marco de las ventanas del chat (video del comprobante, recordatorio de pago, plantillas del piloto): fondo oscuro,
// tarjeta blanca con título y ✕, y los botones "Cancelar" / "Enviar". Mismos estilos que tenía cada ventana.
import React from 'react';
import type { ModalActionsProps, ModalShellProps } from '../../types/chat.types';

/** Fondo que cubre la pantalla. */
const OVERLAY_STYLE: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 1000
};

/** Tarjeta de la ventana. */
const CARD_STYLE: React.CSSProperties = {
  width: '100%', maxWidth: '520px', background: '#fff', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.1)', padding: '14px'
};

/** Ventana con título y ✕; un clic afuera la cierra si no está ocupada. */
export const ModalShell: React.FC<ModalShellProps> = ({ title, busy, onClose, scrollable, children }) => (
  <div style={OVERLAY_STYLE} onClick={() => { if (!busy) onClose(); }}>
    <div style={scrollable ? { ...CARD_STYLE, maxHeight: '90vh', overflowY: 'auto' } : CARD_STYLE} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' }}>
        <div style={{ fontWeight: 700 }}>{title}</div>
        <button
          onClick={onClose}
          disabled={busy}
          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '18px' }}
          aria-label="Cerrar"
        >
          ✕
        </button>
      </div>
      {children}
    </div>
  </div>
);

/** "Cancelar" y "Enviar" ("Enviando..." mientras manda). */
export const ModalActions: React.FC<ModalActionsProps> = ({ sending, sendDisabled, onCancel, onSend }) => (
  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
    <button
      onClick={onCancel}
      disabled={sending}
      style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #ccc', background: '#fff', cursor: 'pointer' }}
    >
      Cancelar
    </button>
    <button
      onClick={onSend}
      disabled={sendDisabled}
      style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#008069', color: '#fff', cursor: 'pointer' }}
    >
      {sending ? 'Enviando...' : 'Enviar'}
    </button>
  </div>
);
