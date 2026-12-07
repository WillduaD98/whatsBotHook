// Tests del reconocimiento de los botones de la plantilla due_date_action: el webhook recibe el TEXTO del botón
// tal como se dio de alta en Meta ("Ya pagué", "Pásame los datos de pago", "Necesito ayuda").
import { describe, it, expect } from 'vitest';
import { isStreakButton, isAutomaticReceipt, pilotoPaymentButtonFromMessage, renewalEntryFromMessage } from '../mappers/pilotoBoton.mapper';
import { PILOTO_SEND_RECEIPT_BUTTON } from '../shared/pilotoTemplates.constants';

describe('pilotoPaymentButtonFromMessage', () => {
  it.each([
    ['Ya pagué', 'YA_PAGUE'],
    ['Pásame los datos de pago', 'DATOS_PAGO'],
    ['Necesito ayuda', 'AYUDA']
  ])('texto exacto de Meta "%s" → %s', (texto, esperado) => {
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: texto, interactiveBtnId: undefined })).toBe(esperado);
  });

  it('no depende de acentos, emojis ni mayúsculas', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: 'YA PAGUE', interactiveBtnId: undefined })).toBe('YA_PAGUE');
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: 'pasame los datos de pago', interactiveBtnId: undefined })).toBe('DATOS_PAGO');
  });

  it('solo aplica a botones de plantilla: un botón interactivo del bot (type interactive) no se toma', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'interactive', buttonText: 'Ya pagué', interactiveBtnId: undefined })).toBeNull();
  });

  it('el cliente escribiendo "ya pagué" como texto no se toma como el botón', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'text', buttonText: 'ya pagué', interactiveBtnId: undefined })).toBeNull();
  });

  it('otro botón de plantilla (ej. el gancho de renovación) no es de pago', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: 'Calcular mi próximo crédito', interactiveBtnId: undefined })).toBeNull();
  });

  it('sin texto → null', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: undefined, interactiveBtnId: undefined })).toBeNull();
  });

  it('con el emoji de PILOTO_DROGA_DEL_PAGO.md §2.2 ("Ya pagué ✅") → YA_PAGUE', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: 'Ya pagué ✅', interactiveBtnId: undefined })).toBe('YA_PAGUE');
  });
});

describe('renewalEntryFromMessage', () => {
  it('botón del gancho con el texto de Meta (con acentos) → TEMPLATE', () => {
    expect(renewalEntryFromMessage({ type: 'button', buttonText: 'Calcular mi próximo crédito', text: 'Calcular mi próximo crédito' })).toBe('TEMPLATE');
  });

  it('el cliente escribe solo "renovar" (sin importar mayúsculas/espacios) → TEXT', () => {
    expect(renewalEntryFromMessage({ type: 'text', buttonText: undefined, text: '  Renovar ' })).toBe('TEXT');
  });

  it('"quiero renovar mi crédito" no es la palabra clave sola → null', () => {
    expect(renewalEntryFromMessage({ type: 'text', buttonText: undefined, text: 'quiero renovar mi crédito' })).toBeNull();
  });

  it('el texto que regresa Meta sin acentos ("Calcular mi proximo credito", PILOTO_DROGA_DEL_PAGO.md §2.3) → TEMPLATE', () => {
    expect(renewalEntryFromMessage({ type: 'button', buttonText: 'Calcular mi proximo credito', text: 'Calcular mi proximo credito' })).toBe('TEMPLATE');
  });

  it('el texto del gancho escrito por el cliente (no botón) no es la entrada por plantilla ni la palabra "renovar" → null', () => {
    expect(renewalEntryFromMessage({ type: 'text', buttonText: undefined, text: 'Calcular mi próximo crédito' })).toBeNull();
  });

  it('botón sin texto → null', () => {
    expect(renewalEntryFromMessage({ type: 'button', buttonText: undefined, text: '' })).toBeNull();
  });

  it('un botón de pago no abre la renovación', () => {
    expect(renewalEntryFromMessage({ type: 'button', buttonText: 'Pásame los datos de pago', text: 'Pásame los datos de pago' })).toBeNull();
  });
});

describe('botón "🧾 Mandar comprobante" (lo manda el bot tras los datos de pago)', () => {
  it('tocarlo equivale a "Ya pagué": pide el comprobante', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'interactive', buttonText: '🧾 Mandar comprobante', interactiveBtnId: 'PILOTO_MANDAR_COMPROBANTE' })).toBe('YA_PAGUE');
  });

  it('otro botón interactivo del bot no es de pago', () => {
    expect(pilotoPaymentButtonFromMessage({ type: 'interactive', buttonText: 'Sí, programar ✅', interactiveBtnId: 'RENOV_PROGRAMAR' })).toBeNull();
  });

  it('su título cabe en el límite de 20 caracteres de Meta', () => {
    expect([...PILOTO_SEND_RECEIPT_BUTTON.title].length).toBeLessThanOrEqual(20);
  });
});

describe('isStreakButton (plantilla del día −2)', () => {
  it('el texto exacto de Meta "¿Para qué sirve mi racha?" → sí', () => {
    expect(isStreakButton({ type: 'button', buttonText: '¿Para qué sirve mi racha?' })).toBe(true);
  });

  it('no depende de acentos ni signos', () => {
    expect(isStreakButton({ type: 'button', buttonText: 'Para que sirve mi racha' })).toBe(true);
  });

  it('el cliente escribiéndolo como texto no es el botón', () => {
    expect(isStreakButton({ type: 'text', buttonText: '¿Para qué sirve mi racha?' })).toBe(false);
  });

  it('un botón de pago no es el de la racha', () => {
    expect(isStreakButton({ type: 'button', buttonText: 'Ya pagué' })).toBe(false);
    expect(pilotoPaymentButtonFromMessage({ type: 'button', buttonText: '¿Para qué sirve mi racha?', interactiveBtnId: undefined })).toBeNull();
  });

  it('sin texto → no', () => {
    expect(isStreakButton({ type: 'button', buttonText: undefined })).toBe(false);
  });
});

describe('isAutomaticReceipt', () => {
  const base = { pendingReceiptStage: 'CLIENTE:comprobante_pendiente' };

  it.each([['image'], ['document']])('foto/PDF (%s) en cualquier stage normal → comprobante', (type) => {
    expect(isAutomaticReceipt({ ...base, type, mediaUrl: '/uploads/x.jpg', stage: 'start' })).toBe(true);
  });

  it.each(['image', 'document'] as const)('en el flujo de prospectos (%s) es una foto o comprobante de domicilio de la solicitud, no un comprobante de pago', (type) => {
    expect(isAutomaticReceipt({ ...base, type, mediaUrl: '/uploads/x.jpg', stage: 'PROSPECTO' })).toBe(false);
  });

  it('con un comprobante ya en revisión se respeta el flujo actual (no se duplica)', () => {
    expect(isAutomaticReceipt({
      ...base, type: 'image', mediaUrl: '/uploads/x.jpg', stage: 'CLIENTE:comprobante_pendiente'
    })).toBe(false);
  });

  // spec-12 ronda 5c: el comprobante es una foto o un PDF (spec-05-inventario:28); otro adjunto descargado no lo es.
  it.each(['audio', 'video', 'sticker'])('%s descargado (con mediaUrl) no es comprobante → no', (type) => {
    expect(isAutomaticReceipt({ ...base, type, mediaUrl: '/uploads/x.bin', stage: 'start' })).toBe(false);
  });

  it('sin archivo descargado (mediaUrl vacío) o un texto → no', () => {
    expect(isAutomaticReceipt({ ...base, type: 'image', mediaUrl: undefined, stage: 'start' })).toBe(false);
    expect(isAutomaticReceipt({ ...base, type: 'text', mediaUrl: undefined, stage: 'start' })).toBe(false);
  });
});
