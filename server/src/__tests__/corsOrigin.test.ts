// Tests puros de resolveCorsOrigin (spec-00 F2, D-F2 = B). El esperado sale de la tabla de "Comportamiento"
// del spec: prod con allowlist → la lista; prod sin ella → false; dev con allowlist → la lista; dev sin ella → true.
// El legado CORS_ORIGIN lo resuelve app.ts (no esta función) → se prueba por HTTP en app.cors.test.ts.
import { describe, expect, it } from 'vitest';
import { resolveCorsOrigin } from '../utils/corsOrigin.js';

const PANEL = 'https://panel.example';
const OTHER = 'https://otro.example';

describe('resolveCorsOrigin · tabla del spec', () => {
  it('production + allowlist definida → solo esa allowlist', () => {
    expect(resolveCorsOrigin(PANEL, 'production')).toEqual([PANEL]);
  });

  it.each([undefined, '', '   '])('production + variable ausente/vacía (%j) → false (falla cerrado)', (raw) => {
    expect(resolveCorsOrigin(raw, 'production')).toBe(false);
  });

  it.each(['development', 'test', undefined])('ambiente %j + allowlist definida → esa allowlist', (nodeEnv) => {
    expect(resolveCorsOrigin(`${PANEL},${OTHER}`, nodeEnv)).toEqual([PANEL, OTHER]);
  });

  it.each(['development', 'test', undefined])('ambiente %j + variable ausente → true', (nodeEnv) => {
    expect(resolveCorsOrigin(undefined, nodeEnv)).toBe(true);
  });
});

describe('resolveCorsOrigin · formato de la allowlist (split por coma, trim, sin vacíos)', () => {
  it.each(['production', 'development'])('%s: separa por coma, recorta y descarta vacíos', (nodeEnv) => {
    expect(resolveCorsOrigin(`  ${PANEL} ,, ${OTHER} ,`, nodeEnv)).toEqual([PANEL, OTHER]);
  });

  it('production: una variable solo con comas/espacios no abre nada (nunca true)', () => {
    const result = resolveCorsOrigin(' , ,', 'production');
    expect(result).not.toBe(true);
    expect(Array.isArray(result) ? result : []).toEqual([]);
  });
});

describe('resolveCorsOrigin · regla dura: nunca origin true en production', () => {
  it.each([undefined, '', '  ', ',', PANEL, `${PANEL}, ${OTHER}`, '*'])('production + %j → nunca true', (raw) => {
    expect(resolveCorsOrigin(raw, 'production')).not.toBe(true);
  });
});
