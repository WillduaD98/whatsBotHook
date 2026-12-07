// Tests de `readSentMessageId` (spec-11, frontera §17): de la respuesta de Graph a un envío solo se lee el id del
// mensaje (`messages[0].id`, texto de 1 a 256 caracteres). Si no tiene esa forma, se devuelven los problemas con
// solo código y ruta (sin valores: la respuesta podría traer el teléfono).
import { describe, expect, it } from 'vitest';
import { readSentMessageId } from '../mappers/whatsappSendResponse.mapper.js';

describe('readSentMessageId', () => {
  it('respuesta normal de Meta → el id del primer mensaje', () => {
    const value = { messaging_product: 'whatsapp', contacts: [{ input: '524771234567', wa_id: '5214771234567' }], messages: [{ id: 'wamid.ABC' }] };
    expect(readSentMessageId({ value })).toStrictEqual({ ok: true, messageId: 'wamid.ABC' });
  });

  it('id de 256 caracteres (tope) → se acepta; de 257 → no', () => {
    expect(readSentMessageId({ value: { messages: [{ id: 'w'.repeat(256) }] } })).toStrictEqual({ ok: true, messageId: 'w'.repeat(256) });
    expect(readSentMessageId({ value: { messages: [{ id: 'w'.repeat(257) }] } }).ok).toBe(false);
  });

  it.each([
    { label: 'sin messages', value: { messaging_product: 'whatsapp' }, path: 'messages' },
    { label: 'messages vacío', value: { messages: [] }, path: 'messages' },
    { label: 'id vacío', value: { messages: [{ id: '' }] }, path: 'messages.0.id' },
    { label: 'id que no es texto', value: { messages: [{ id: 123 }] }, path: 'messages.0.id' }
  ])('$label → ok false con la ruta del problema', ({ value, path }) => {
    const result = readSentMessageId({ value });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.path)).toStrictEqual([path]);
  });

  it.each([null, undefined, 'ok', 42])('respuesta que no es objeto (%j) → ok false', (value) => {
    expect(readSentMessageId({ value }).ok).toBe(false);
  });

  it('los problemas no llevan valores de la respuesta (solo código y ruta)', () => {
    const result = readSentMessageId({ value: { messages: [{ id: 5214771234567 }] } });
    expect(JSON.stringify(result)).not.toContain('5214771234567');
  });
});
