// Tests puros de utils/fsErrors.ts: "el archivo no está" es un resultado esperado, cualquier otra falla del disco no.
// Regla (spec-12 ronda 4, decisión C de WD "dejemos la mas etable o completa unicamente"): ENOENT y ENOTDIR son
// "no está"; cualquier otro code (o ninguno) no.
import { describe, expect, it } from 'vitest';
import { isFileNotFoundError } from '../utils/fsErrors.js';

describe('isFileNotFoundError', () => {
  it.each(['ENOENT', 'ENOTDIR'])('code %s → sí', (code) => {
    expect(isFileNotFoundError({ value: Object.assign(new Error('fs'), { code }) })).toBe(true);
  });

  it.each(['EACCES', 'EMFILE', 'EISDIR', 'enoent'])('code %s → no', (code) => {
    expect(isFileNotFoundError({ value: Object.assign(new Error('fs'), { code }) })).toBe(false);
  });

  it.each([
    { label: 'error sin code', value: new Error('fs') },
    { label: 'null', value: null },
    { label: 'texto', value: 'ENOENT' }
  ])('$label → no', ({ value }) => {
    expect(isFileNotFoundError({ value })).toBe(false);
  });
});
