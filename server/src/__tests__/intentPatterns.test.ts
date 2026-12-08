// Tests de utils/intentPatterns.ts (spec-14 A4a ronda 1), puros. Esperados desde spec-14 "A4: alcance final aprobado"
// (WD 2026-12-07), punto 1: la entrada escrita a la atención es "atención personalizada", sola o dentro del mensaje;
// ya no cuentan "asesor", "persona", "humano", "soporte" ni "atención" suelta.
import { describe, expect, it } from 'vitest';
import { GREETING_PATTERNS, isAttentionRequest, matchesAnyPattern } from '../utils/intentPatterns.js';

describe('isAttentionRequest', () => {
  it.each(['atención personalizada', 'Atencion Personalizada', 'quiero ATENCIÓN PERSONALIZADA, por favor', 'hola, quiero atención personalizada'])(
    '%j → pide atención',
    (text) => {
      expect(isAttentionRequest({ text })).toBe(true);
    }
  );

  it.each(['atención', 'personalizada', 'asesor', 'quiero hablar con una persona', 'soporte', 'atención al cliente', ''])(
    '%j → no pide atención',
    (text) => {
      expect(isAttentionRequest({ text })).toBe(false);
    }
  );
});

describe('matchesAnyPattern', () => {
  it('coincide si alguno de los patrones coincide con el texto (ya normalizado); con ninguno o sin patrones, no', () => {
    expect(matchesAnyPattern({ text: 'buenas tardes', patterns: GREETING_PATTERNS })).toBe(true);
    expect(matchesAnyPattern({ text: 'requisitos', patterns: GREETING_PATTERNS })).toBe(false);
    expect(matchesAnyPattern({ text: 'hola', patterns: [] })).toBe(false);
  });
});
