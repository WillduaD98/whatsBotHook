// Tests puros de la ubicación en el mensaje que recibe el panel (mappers/messageDto.mapper.ts), sin BD. Esperados desde
// spec-28 (WD 2026-12-09, "me parece bien ambas recomendaciones" + aclaración del Arquitecto): toda ubicación que manda
// un cliente se guarda como "📍 Ubicación compartida" con sus coordenadas, y el DTO del mensaje manda
// `location: { lat, lng }` (solo esos dos campos); `null` si el mensaje no es ubicación. Los demás campos del DTO se
// cuidan en messages.routes.test.ts.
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
      location: { lat: 21.125, lng: -101.686 }, createdAt: '2026-12-09T16:00:00.000Z'
    });
  });

  it('mensaje de texto (sin ubicación) → location null', () => {
    expect(toMessageDto({ message: TEXT_MESSAGE }).location).toBeNull();
  });
});
