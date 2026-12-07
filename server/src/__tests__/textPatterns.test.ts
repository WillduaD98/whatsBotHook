// Tests puros de utils/textPatterns.ts (spec-03b): reglas de texto del bot como regex con nombre. Sin I/O ni mocks.
// El esperado sale de la regla de negocio:
// - matchesReturnToMenu (E17, Fase 1c + Fase 2b): sobre la forma toExitCandidate, "regresa|regresar|regreso|regresame"
//   + conector opcional "al"/"l"/"a" + "menu"/"inicio" opcional, y nada más. El atajo "0" NO es de esta regla (vive en
//   el mapper, isReturnToMenuCommand).
// - isMenuExitWord (salida al menú en renovación, paso 2a): el texto con normalizeText es EXACTAMENTE "menu", "0" o
//   "regresar"; frases que solo las contienen no cuentan.
// - escapeRegex (§24, búsqueda $regex del panel): cada carácter especial de regex queda literal.
// - collapseRepeatedSpaces / hasLineBreakOrTab (spec-12 ronda 4, beneficio del piloto): Meta no acepta más de 4
//   espacios seguidos ni saltos de línea o tabs en una variable; se compactan SOLO los espacios (no tabs).
// spec-08: matchesDeclinedSubscription (rechazo de suscripción) salió con la suscripción (decisión de WD 2026-12-03).
import { describe, expect, it } from 'vitest';
import {
  collapseRepeatedSpaces,
  escapeRegex,
  hasLineBreakOrTab,
  isMenuExitWord,
  isMexicanWaId,
  isUnsignedInteger,
  matchesReturnToMenu,
  startsWithSoloWord
} from '../utils/textPatterns.js';

// spec-05: waId mexicano interno (52 + 10 dígitos), entero sin signo (CSV del piloto) y "solo" como primera palabra
// suelta (E26, menuShortcuts).
describe('isMexicanWaId', () => {
  it.each([
    ['525512345678', true],
    ['5215512345678', false],
    ['5512345678', false],
    ['52551234567a', false],
    ['', false]
  ])('%j → %j', (text, expected) => {
    expect(isMexicanWaId({ text })).toBe(expected);
  });
});

describe('isUnsignedInteger', () => {
  it.each([
    ['0', true],
    ['12', true],
    ['1.5', false],
    ['-3', false],
    ['siete', false],
    ['', false]
  ])('%j → %j', (text, expected) => {
    expect(isUnsignedInteger({ text })).toBe(expected);
  });
});

describe('startsWithSoloWord', () => {
  it.each([
    ['solo saludar', true],
    ['solo', true],
    ['solo, gracias', true],
    ['soloman', false],
    ['yo solo', false],
    ['', false]
  ])('%j → %j', (text, expected) => {
    expect(startsWithSoloWord({ text })).toBe(expected);
  });
});

describe('matchesReturnToMenu (E17)', () => {
  it.each([
    'regresa', 'regresar', 'regreso', 'regresame', 'regresaralmenu', 'regresarinicio', 'regresaralinicio', 'regresomenu',
    'regresalmenu', 'regresalinicio', 'regresaramenu'
  ])('%j → orden de volver al menú', (text) => {
    expect(matchesReturnToMenu({ text })).toBe(true);
  });

  it.each(['0', 'meregresaronelpago', 'regresaron', 'regresarmenuya', '10', 'menu', ''])('%j → no es la orden', (text) => {
    expect(matchesReturnToMenu({ text })).toBe(false);
  });
});

describe('isMenuExitWord (salir al menú desde renovación)', () => {
  it.each(['menu', 'Menú', '  MENU  ', 'menú!', '0', 'regresar', 'Regresar.', 'REGRESAR'])('%j → sale al menú', (text) => {
    expect(isMenuExitWord({ text })).toBe(true);
  });

  it.each(['ir al menu', 'regresar al menu', 'regresa', '00', '10', 'hola', ''])('%j → no es la palabra sola', (text) => {
    expect(isMenuExitWord({ text })).toBe(false);
  });
});

describe('escapeRegex (texto del usuario como literal en $regex)', () => {
  it.each([
    ['1.5', '1\\.5'],
    ['a*b+c?', 'a\\*b\\+c\\?'],
    ['^(x|y)$', '\\^\\(x\\|y\\)\\$'],
    ['[a]{2}', '\\[a\\]\\{2\\}'],
    ['c:\\ruta', 'c:\\\\ruta'],
    ['12345', '12345'],
    ['', '']
  ])('%j → %j', (text, expected) => {
    expect(escapeRegex({ text })).toBe(expected);
  });

  it('el patrón escapado solo coincide con el texto literal', () => {
    const pattern = new RegExp(escapeRegex({ text: 'a.b' }));
    expect(pattern.test('a.b')).toBe(true);
    expect(pattern.test('axb')).toBe(false);
  });
});

describe('collapseRepeatedSpaces (beneficio del piloto)', () => {
  it.each([
    { text: 'más     plazos', expected: 'más plazos' },
    { text: '  más  plazos  ', expected: ' más plazos ' },
    { text: 'más plazos', expected: 'más plazos' },
    { text: 'más\t\tplazos', expected: 'más\t\tplazos' },
    { text: 'más\n\nplazos', expected: 'más\n\nplazos' }
  ])('$text → $expected', ({ text, expected }) => {
    expect(collapseRepeatedSpaces({ text })).toBe(expected);
  });
});

describe('hasLineBreakOrTab (beneficio del piloto)', () => {
  it.each(['más\nplazos', 'más\rplazos', 'más\tplazos', '\n'])('%j → sí', (text) => {
    expect(hasLineBreakOrTab({ text })).toBe(true);
  });

  it.each(['más plazos', 'más     plazos', ''])('%j → no', (text) => {
    expect(hasLineBreakOrTab({ text })).toBe(false);
  });
});
