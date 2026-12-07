// Tests puros de utils/csv.ts (spec-03b paso 2a; antes el parser vivía dentro de credits.controller.ts). Sin I/O.
// Regla del parser (la misma de antes del movimiento): filas separadas por \r\n, \r o \n; se quita el BOM inicial
// (Excel); se descartan las líneas vacías; los campos se separan por coma salvo dentro de comillas dobles, donde ""
// es una comilla literal; las comillas que delimitan el campo no quedan en el valor; los espacios se conservan.
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../utils/csv.js';
import { toCsvHeaderKey } from '../utils/normalize.js';

/** BOM (U+FEFF) que Excel pone al inicio de un CSV UTF-8; por código para que se vea en el archivo (es invisible). */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

describe('parseCsv · filas y campos', () => {
  it('separa por coma y conserva los espacios de cada campo', () => {
    expect(parseCsv({ text: 'a,b,c\n1, 2 ,3' })).toEqual([['a', 'b', 'c'], ['1', ' 2 ', '3']]);
  });

  it.each([
    ['\\r\\n (Windows)', 'a,b\r\n1,2'],
    ['\\r (Mac clásico)', 'a,b\r1,2'],
    ['\\n (Unix)', 'a,b\n1,2']
  ])('fin de línea %s → mismas filas', (_label, text) => {
    expect(parseCsv({ text })).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('las líneas vacías (intermedias o al final) se descartan', () => {
    expect(parseCsv({ text: 'a,b\n\n1,2\n\n' })).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('campos vacíos se conservan como ""', () => {
    expect(parseCsv({ text: ',x,' })).toEqual([['', 'x', '']]);
  });

  it('BOM inicial de Excel se quita (no queda pegado al primer encabezado)', () => {
    expect(parseCsv({ text: `${BYTE_ORDER_MARK}numero,monto\n1,2` })).toEqual([['numero', 'monto'], ['1', '2']]);
  });

  it('CSV de Excel con BOM: el primer encabezado se reconoce como "numerocredito" (no queda el BOM pegado)', () => {
    const [headerRow] = parseCsv({ text: `${BYTE_ORDER_MARK}Número Crédito,Monto\n000123,5000` });
    expect(headerRow.map((header) => toCsvHeaderKey({ text: header }))).toEqual(['numerocredito', 'monto']);
  });

  it('texto vacío → sin filas', () => {
    expect(parseCsv({ text: '' })).toEqual([]);
  });
});

describe('parseCsv · comillas dobles', () => {
  it('una coma dentro de comillas es parte del campo; las comillas delimitadoras no quedan', () => {
    expect(parseCsv({ text: 'a,"b, c",d' })).toEqual([['a', 'b, c', 'd']]);
  });

  it('"" dentro de comillas es una comilla literal', () => {
    expect(parseCsv({ text: '"di ""hola""",x' })).toEqual([['di "hola"', 'x']]);
  });

  it('un campo que solo es una comilla escapada: """" → "', () => {
    expect(parseCsv({ text: 'a,""""' })).toEqual([['a', '"']]);
  });

  it('"" como campo completo es un campo vacío', () => {
    expect(parseCsv({ text: '"",x' })).toEqual([['', 'x']]);
  });
});
