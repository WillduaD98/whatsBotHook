// Tests puros de utils/unknownReaders.ts (spec-06 E1b): lectores tolerantes de datos externos sin forma garantizada
// (payload de Meta, campos Mixed de BD). Regla: nunca lanzan; lo que no tiene la forma esperada sale undefined.
// - readRecord: solo un objeto (no null ni arreglo) → una copia superficial con las mismas claves.
// - readList: solo un arreglo → el mismo arreglo.
// - readString: texto tal cual; número → su texto; cualquier otra cosa → undefined.
// - readField: la clave del valor si el valor es objeto; si no, undefined.
import { describe, expect, it } from 'vitest';
import { readField, readList, readRecord, readString } from '../utils/unknownReaders.js';

describe('readRecord', () => {
  it('objeto → copia superficial con las mismas claves (otra referencia, mismos valores internos)', () => {
    const inner = { body: 'hola' };
    const source = { type: 'text', text: inner };
    const record = readRecord({ value: source });
    expect(record).toStrictEqual({ type: 'text', text: { body: 'hola' } });
    expect(record).not.toBe(source);
    expect(record?.text).toBe(inner);
  });

  it.each([null, undefined, 'texto', 7, true, [], [{ a: 1 }]])('%j → undefined', (value) => {
    expect(readRecord({ value })).toBeUndefined();
  });
});

describe('readList', () => {
  it('arreglo → el mismo arreglo', () => {
    const list = [{ id: 'a' }, 'b'];
    expect(readList({ value: list })).toBe(list);
  });

  it.each([null, undefined, 'ab', 3, { 0: 'a', length: 1 }])('%j → undefined', (value) => {
    expect(readList({ value })).toBeUndefined();
  });
});

describe('readString', () => {
  it.each<[unknown, string | undefined]>([
    ['hola', 'hola'],
    ['', ''],
    [8000, '8000'],
    [0, '0'],
    [null, undefined],
    [undefined, undefined],
    [true, undefined],
    [{}, undefined],
    [['a'], undefined]
  ])('%j → %j', (value, expected) => {
    expect(readString({ value })).toBe(expected);
  });
});

describe('readField', () => {
  it('objeto con la clave → su valor; sin la clave → undefined', () => {
    expect(readField({ source: { from: '5215512345678' }, key: 'from' })).toBe('5215512345678');
    expect(readField({ source: { from: '5215512345678' }, key: 'id' })).toBeUndefined();
  });

  it.each([null, undefined, 'from', ['5215512345678']])('fuente %j que no es objeto → undefined', (source) => {
    expect(readField({ source, key: 'from' })).toBeUndefined();
  });
});
