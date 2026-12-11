// Tests puros de la ubicación en el mensaje que recibe el panel (mappers/messageDto.mapper.ts), sin BD. Esperados desde
// spec-28 (WD 2026-12-09, "me parece bien ambas recomendaciones" + aclaración del Arquitecto): toda ubicación que manda
// un cliente se guarda como "📍 Ubicación compartida" con sus coordenadas, y el DTO del mensaje manda
// `location: { lat, lng }` (solo esos dos campos); `null` si el mensaje no es ubicación. Los demás campos del DTO se
// cuidan en messages.routes.test.ts. spec-44 (cambio declarado): el DTO suma `deliveryError` — `{ code, title }` de un
// mensaje que Meta no entregó, `null` si no lo tiene; el `details` de Meta nunca sale al panel.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { toMessageDto } from '../mappers/messageDto.mapper.js';
import type { MessageLean } from '../types/panelMessage.types.js';

const SAVED_AT = new Date('2026-12-09T16:00:00.000Z');
/** Ubicación del cliente tal como queda en el historial (spec-28). */
const LOCATION_MESSAGE: MessageLean = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a01'), waId: '525512345678', direction: 'incoming', messageId: 'wamid.IN-LOC',
  type: 'location', text: '📍 Ubicación compartida', location: { lat: 21.125, lng: -101.686 }, createdAt: SAVED_AT, updatedAt: SAVED_AT
};
/** Texto del cliente: Mongo no le pone `location`. */
const TEXT_MESSAGE: MessageLean = {
  _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a02'), waId: '525512345678', direction: 'incoming', messageId: 'wamid.IN-TXT',
  type: 'text', text: 'Hola', createdAt: SAVED_AT, updatedAt: SAVED_AT
};

describe('toMessageDto · ubicación (spec-28)', () => {
  it('mensaje de ubicación → su texto y location con lat y lng', () => {
    expect(toMessageDto({ message: LOCATION_MESSAGE })).toStrictEqual({
      id: '64b7f0c2a1b2c3d4e5f60a01', waId: '525512345678', direction: 'incoming', text: '📍 Ubicación compartida', type: 'location',
      location: { lat: 21.125, lng: -101.686 }, deliveryError: null, createdAt: '2026-12-09T16:00:00.000Z'
    });
  });

  it('mensaje de texto (sin ubicación) → location null', () => {
    expect(toMessageDto({ message: TEXT_MESSAGE }).location).toBeNull();
  });
});

describe('toMessageDto · el error de entrega (spec-44)', () => {
  const FAILED_WITHOUT_ERROR: MessageLean = {
    _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60a03'), waId: '525512345678', direction: 'outgoing', messageId: 'wamid.OUT-1',
    type: 'text', text: 'Aviso', status: 'failed', createdAt: SAVED_AT, updatedAt: SAVED_AT
  };
  const FAILED: MessageLean = {
    ...FAILED_WITHOUT_ERROR, deliveryError: { code: 131047, title: 'Mensaje de reactivación', details: 'More than 24 hours have passed' }
  };

  it('"failed" con su error → solo code y título; nunca details', () => {
    const dto = toMessageDto({ message: FAILED });
    expect(dto.deliveryError).toStrictEqual({ code: 131047, title: 'Mensaje de reactivación' });
    expect(JSON.stringify(dto)).not.toContain('More than 24 hours');
  });

  it('"failed" sin error guardado → null', () => {
    expect(toMessageDto({ message: FAILED_WITHOUT_ERROR }).deliveryError).toBeNull();
  });
});

// spec-48 M6: el archivo que no se guardó por el tope diario lleva la marca para que el panel muestre la nota; el peso
// guardado (`mediaBytes`) es solo para el tope y no sale.
describe('toMessageDto · archivo no recibido por el tope diario (spec-48)', () => {
  it('foto rechazada → mediaRejected DAILY_QUOTA, sin mediaUrl ni peso', () => {
    const rejected: MessageLean = { ...TEXT_MESSAGE, type: 'image', text: '', mimeType: 'image/jpeg', mediaRejected: 'DAILY_QUOTA' };
    const dto = toMessageDto({ message: rejected });
    expect(dto).toMatchObject({ type: 'image', mimeType: 'image/jpeg', mediaRejected: 'DAILY_QUOTA' });
    expect([dto.mediaUrl, 'mediaBytes' in dto]).toStrictEqual([undefined, false]);
  });

  it('foto guardada con su peso → su mediaUrl, sin la marca y sin el peso', () => {
    const saved: MessageLean = { ...TEXT_MESSAGE, type: 'image', text: '', mediaUrl: '/uploads/foto.jpeg', mimeType: 'image/jpeg', mediaBytes: 2048 };
    const dto = toMessageDto({ message: saved });
    expect(dto.mediaUrl).toBe('/uploads/foto.jpeg');
    expect(['mediaRejected' in dto, 'mediaBytes' in dto]).toStrictEqual([false, false]);
  });
});
