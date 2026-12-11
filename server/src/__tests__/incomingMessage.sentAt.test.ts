// La hora de un mensaje entrante de Meta (spec-53 R1, `readInboundSentAt` + schemas/inboundMessageTime.schema.ts), pura.
// Es el reloj de los recordatorios: la ventana de 24 h de Meta cuenta desde que el cliente mandó el mensaje, no desde que
// el worker lo procesa. Esperados literales: `timestamp` en segundos (texto o número) → esa hora; si falta o no es un
// entero positivo → la hora de respaldo (la de proceso).
import { describe, expect, it } from 'vitest';
import { readInboundSentAt } from '../mappers/incomingMessage.mapper.js';

const FALLBACK = new Date('2026-12-11T12:00:00.000Z');

describe('readInboundSentAt', () => {
  it.each([
    { label: 'texto "1765400000"', value: { timestamp: '1765400000', type: 'text' } },
    { label: 'número 1765400000', value: { timestamp: 1765400000 } }
  ])('$label → 2025-12-10T20:53:20Z', ({ value }) => {
    expect(readInboundSentAt({ value, fallback: FALLBACK })).toStrictEqual(new Date('2025-12-10T20:53:20.000Z'));
  });

  it.each([
    { label: 'sin timestamp', value: { type: 'text' } },
    { label: 'texto no numérico', value: { timestamp: 'ayer' } },
    { label: 'cero', value: { timestamp: '0' } },
    { label: 'negativo', value: { timestamp: '-5' } },
    { label: 'con decimales', value: { timestamp: '1765400000.5' } },
    { label: 'null', value: { timestamp: null } },
    { label: 'el mensaje no es objeto', value: 'hola' },
    { label: 'sin mensaje', value: undefined }
  ])('$label → la hora de respaldo', ({ value }) => {
    expect(readInboundSentAt({ value, fallback: FALLBACK })).toBe(FALLBACK);
  });
});
