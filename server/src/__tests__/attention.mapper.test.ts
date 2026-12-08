// Reglas puras de la atención personalizada (mappers/attention.mapper.ts, spec-14 A4a), sin BD. Esperados desde spec-14
// "A4: alcance final aprobado" (WD 2026-12-07): estados tipados con transiciones explícitas (§16 regla 9): nombre →
// motivo → escribiendo → en espera; se salta el nombre si ya se tiene; entra con el botón "Atención personal" o la frase
// "atención personalizada"; tope del nombre 120 caracteres (literal, §4); aviso del 3.er "no entendí" con o sin teléfono.
import { describe, expect, it } from 'vitest';
import {
  buildUnknownEscalationText,
  firstAttentionStatus,
  isAllowedAttentionTransition,
  isAttentionEntry,
  readAttentionName
} from '../mappers/attention.mapper.js';

const HOURS = 'de lunes a viernes de 8:30 a.m. a 5:30 p.m.';
const STATUSES = ['ASKING_NAME', 'ASKING_REASON', 'WRITING', 'QUEUED'] as const;
const ALLOWED = [['ASKING_NAME', 'ASKING_REASON'], ['ASKING_REASON', 'WRITING'], ['WRITING', 'QUEUED']];

describe('isAllowedAttentionTransition', () => {
  const cases = STATUSES.flatMap((from) => STATUSES.map((to) => [from, to, ALLOWED.some(([a, b]) => a === from && b === to)] as const));
  it.each(cases)('%s → %s: %j', (from, to, expected) => {
    expect(isAllowedAttentionTransition({ from, to })).toBe(expected);
  });
});

describe('firstAttentionStatus', () => {
  it('sin nombre → ASKING_NAME; con nombre → ASKING_REASON', () => {
    expect(firstAttentionStatus({ knownName: null })).toBe('ASKING_NAME');
    expect(firstAttentionStatus({ knownName: 'Ana' })).toBe('ASKING_REASON');
  });
});

describe('isAttentionEntry', () => {
  it.each([
    [{ text: 'Atención personal', interactiveBtnId: 'ATTENTION_MENU' }, true],
    [{ text: 'quiero atención personalizada', interactiveBtnId: undefined }, true],
    [{ text: 'asesor', interactiveBtnId: undefined }, false],
    [{ text: 'Menú', interactiveBtnId: 'NAV_MENU' }, false]
  ])('%j → %j', (input, expected) => {
    expect(isAttentionEntry(input)).toBe(expected);
  });
});

describe('readAttentionName', () => {
  it.each([
    ['  Ana López ', 'Ana López'],
    ['', null],
    ['   ', null],
    ['A'.repeat(120), 'A'.repeat(120)],
    ['A'.repeat(121), null]
  ])('%j → %j', (text, expected) => {
    expect(readAttentionName({ text })).toBe(expected);
  });
});

describe('buildUnknownEscalationText', () => {
  it('con teléfono → el teléfono con el horario y la opción de pedir atención aquí', () => {
    expect(buildUnknownEscalationText({ contactTel: ' 477 123 4567 ' })).toBe(
      `Parece que no te estoy entendiendo 🙏 Puedes llamarnos al 477 123 4567 ${HOURS}, o pedir atención personalizada aquí mismo.`
    );
  });

  it.each(['', '   '])('sin teléfono (%j) → se omite esa parte', (contactTel) => {
    expect(buildUnknownEscalationText({ contactTel })).toBe('Parece que no te estoy entendiendo 🙏 Puedes pedir atención personalizada aquí mismo.');
  });
});
