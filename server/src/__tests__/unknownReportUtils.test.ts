// Utilidades del reporte de "no te entendí" (spec-23 paso 1), sin BD. Esperados desde spec-23:
// - "7. CSV, decidido" (reglas 1–8, casos del especialista): toda celda entre comillas, `"` duplicada, `,` entre celdas,
//   `\r\n` al final de cada fila (también la última), los saltos dentro de la celda tal cual, el BOM al inicio (sin
//   `sep=`), un `'` delante de las celdas de TEXTO que empiezan con = + - @ \t \r (no en números), sin recortar ni
//   normalizar; sin filas → solo el BOM. No se relee con parseCsv (no soporta saltos dentro de una celda).
// - "Precisiones" (e): se tapan las secuencias de 4 o más dígitos, un "#" por dígito. "(d) Exacto": ≤ 300 queda igual;
//   ≥ 301 → los primeros 300 + "…", por code points. "(a)": la semana empieza en lunes, en hora de México.
// - "Decisiones" (1): `--out` no puede quedar dentro del repo; (4): `--since YYYY-MM-DD`.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { serializeCsv } from '../utils/csv.js';
import { mondayOfWeekInMexico, startOfCalendarDayInMexico } from '../utils/fecha.js';
import { maskLongDigitRuns, truncateText } from '../utils/normalize.js';
import { isInsideFolder } from '../utils/paths.js';
import { startsWithLiteral } from '../utils/textPatterns.js';

const BOM = '﻿';

describe('serializeCsv · una celda', () => {
  it.each([
    ['texto simple', 'hola', '"hola"'],
    ['con coma', 'a, b', '"a, b"'],
    ['con comillas', 'dijo "sí"', '"dijo ""sí"""'],
    ['solo una comilla', '"', '""""'],
    ['salto \\n dentro', 'uno\ndos', '"uno\ndos"'],
    ['salto \\r\\n dentro', 'uno\r\ndos', '"uno\r\ndos"'],
    ['emojis compuestos', '👨‍👩‍👧 🇲🇽 👍🏽', '"👨‍👩‍👧 🇲🇽 👍🏽"'],
    ['celda vacía', '', '""'],
    ['= al inicio', '=1+1', '"\'=1+1"'],
    ['+ al inicio', '+52', '"\'+52"'],
    ['- al inicio', '-x', '"\'-x"'],
    ['@ al inicio', '@SUM(A1)', '"\'@SUM(A1)"'],
    ['tab al inicio', '\tx', '"\'\tx"'],
    ['\\r al inicio', '\rx', '"\'\rx"'],
    ['=HYPERLINK', '=HYPERLINK("http://x")', '"\'=HYPERLINK(""http://x"")"'],
    ['= en medio, no al inicio', 'a=b', '"a=b"'],
    ['espacios sin recortar', '  hola  ', '"  hola  "']
  ])('%s → %j', (_label, value, cell) => {
    expect(serializeCsv({ rows: [[value]] })).toBe(`${BOM}${cell}\r\n`);
  });

  it.each([[-3, '"-3"'], [0, '"0"'], [12.5, '"12.5"']])('número %j → %j (sin apóstrofo)', (value, cell) => {
    expect(serializeCsv({ rows: [[value]] })).toBe(`${BOM}${cell}\r\n`);
  });
});

describe('serializeCsv · el archivo', () => {
  it('encabezado y filas: BOM, comas entre celdas y \\r\\n al final de cada fila, incluida la última', () => {
    const rows = [['semana', 'total', 'texto'], ['2026-12-07', 12, 'hola, ¿cómo?'], ['2026-12-14', 0, '']];
    expect(serializeCsv({ rows })).toBe(`${BOM}"semana","total","texto"\r\n"2026-12-07","12","hola, ¿cómo?"\r\n"2026-12-14","0",""\r\n`);
  });

  it('una tabla sin filas → solo el BOM (sin la línea sep=)', () => {
    expect(serializeCsv({ rows: [] })).toBe(BOM);
  });
});

describe('maskLongDigitRuns · 4 o más dígitos', () => {
  it.each([
    ['mi número es 5512345678', 'mi número es ##########'],
    ['crédito CR1234', 'crédito CR####'],
    ['pago 1500 pesos', 'pago #### pesos'],
    ['tengo 123', 'tengo 123'],
    ['mandé 2 fotos a las 5', 'mandé 2 fotos a las 5'],
    ['12 3456 78', '12 #### 78'],
    ['', '']
  ])('%j → %j', (text, masked) => {
    expect(maskLongDigitRuns({ text })).toBe(masked);
  });

  it('el largo no cambia', () => {
    const text = 'llama al 5215512345678 o al 1234';
    expect(maskLongDigitRuns({ text })).toHaveLength(text.length);
  });
});

describe('truncateText · 300 code points', () => {
  it.each([
    ['300 exactos → igual, sin "…"', 'a'.repeat(300), 'a'.repeat(300)],
    ['301 → los primeros 300 + "…"', 'a'.repeat(301), `${'a'.repeat(300)}…`],
    ['corto → igual', 'hola', 'hola'],
    ['emojis: 300 emojis caben (no se cuentan unidades UTF-16)', '😀'.repeat(300), '😀'.repeat(300)],
    ['emojis: 301 → 300 emojis completos + "…"', '😀'.repeat(301), `${'😀'.repeat(300)}…`]
  ])('%s', (_label, text, cut) => {
    expect(truncateText({ text, maxLength: 300 })).toBe(cut);
  });

  it('se tapa antes de recortar: un número largo al final sale tapado, no partido', () => {
    const text = `${'a'.repeat(296)}5512345678`;
    expect(truncateText({ text: maskLongDigitRuns({ text }), maxLength: 300 })).toBe(`${'a'.repeat(296)}####…`);
  });
});

describe('mondayOfWeekInMexico / startOfCalendarDayInMexico', () => {
  it.each([
    ['2026-12-07', '2026-12-07'],
    ['2026-12-09', '2026-12-07'],
    ['2026-12-13', '2026-12-07'],
    ['2026-12-14', '2026-12-14'],
    ['2027-01-01', '2026-12-28']
  ])('%j → semana del lunes %j', (day, monday) => {
    expect(mondayOfWeekInMexico({ day })).toBe(monday);
  });

  it('un día válido → sus 00:00 en México', () => {
    expect(startOfCalendarDayInMexico({ day: '2026-12-08' })?.getTime()).toBe(Date.parse('2026-12-08T06:00:00.000Z'));
  });

  it.each(['2026-02-30', '8/12/2026', '2026-13-01', 'ayer', ''])('%j → null', (day) => {
    expect(startOfCalendarDayInMexico({ day })).toBeNull();
  });
});

describe('isInsideFolder · no escribir datos dentro del repo', () => {
  const REPO = path.resolve('/tmp/repo');
  it.each([
    ['la misma carpeta', REPO, true],
    ['una hija', path.join(REPO, 'reportes'), true],
    ['un nieto', path.join(REPO, 'a', 'b'), true],
    ['una carpeta llamada "..x" dentro', path.join(REPO, '..x'), true],
    ['una hermana', path.resolve('/tmp/otra'), false],
    ['el padre', path.resolve('/tmp'), false],
    ['un prefijo que no es hija (/tmp/repo-2)', path.resolve('/tmp/repo-2'), false]
  ])('%s → %j', (_label, folderPath, inside) => {
    expect(isInsideFolder({ folder: REPO, path: folderPath })).toBe(inside);
  });
});

describe('startsWithLiteral · el inicio exacto de un texto', () => {
  const pattern = startsWithLiteral({ text: 'Ups, no te entendí (del todo). ¿Ok? [x] 👇' });
  it.each([
    ['el texto tal cual', 'Ups, no te entendí (del todo). ¿Ok? [x] 👇', true],
    ['el texto con algo después', 'Ups, no te entendí (del todo). ¿Ok? [x] 👇 y más', true],
    ['con algo antes (anclado al inicio)', 'Hola. Ups, no te entendí (del todo). ¿Ok? [x] 👇', false],
    ['los especiales no actúan como regex', 'Ups, no te entendí del todo. Ok [x] 👇', false]
  ])('%s → %j', (_label, text, matches) => {
    expect(pattern.test(text)).toBe(matches);
  });
});
