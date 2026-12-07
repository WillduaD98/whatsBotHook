// Estilos de las ventanas del chat (recordatorio de pago, video del comprobante, plantillas del piloto): los mismos que
// tenía cada ventana, en un solo lugar para no repetirlos.
import type React from 'react';
import type { OptionButtonStyleInput } from '../types/chat.types';

/** Estilo de la etiqueta (texto arriba del campo). */
export const MODAL_LABEL_STYLE: React.CSSProperties = { display: 'grid', gap: '4px', fontSize: '0.9em', color: '#334' };

/** Estilo de un campo de texto o de archivo de una ventana. */
export const MODAL_INPUT_STYLE: React.CSSProperties = { width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd' };

/** Estilo de un botón de opción (tipo de recordatorio, plantilla del piloto), resaltado si es el elegido. */
export function optionButtonStyle(input: OptionButtonStyleInput): React.CSSProperties {
  const { active } = input;
  return {
    flex: 1,
    padding: '8px',
    borderRadius: '8px',
    cursor: 'pointer',
    border: active ? '2px solid #008069' : '1px solid #ddd',
    background: active ? '#e8f5f1' : '#fff',
    fontWeight: active ? 700 : 400
  };
}
