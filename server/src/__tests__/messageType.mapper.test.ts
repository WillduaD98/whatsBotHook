// ¿El historial guarda este tipo de mensaje? (spec-39, mappers/messageType.mapper.ts, puro). Esperados desde la
// decisión 6 del spec y "WD (2026-12-10): 1.- no": solo los tipos de la lista del modelo (`MESSAGE_TYPES`) se guardan;
// cualquier otro ("reaction", "button", nada o algo que no es texto) no.
import { describe, expect, it } from 'vitest';
import { isMessageType } from '../mappers/messageType.mapper.js';

describe('isMessageType', () => {
  it.each(['text', 'image', 'location', 'document', 'audio', 'video', 'sticker', 'template', 'interactive', 'unknown'])('%s → se guarda', (type) => {
    expect(isMessageType(type)).toBe(true);
  });

  it.each(['reaction', 'button', 'TEXT', '', undefined, null, 5])('%j → no se guarda', (value) => {
    expect(isMessageType(value)).toBe(false);
  });
});
