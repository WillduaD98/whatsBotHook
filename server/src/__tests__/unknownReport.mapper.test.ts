// El reporte de "no te entendí" (mappers/unknownReport.mapper.ts, spec-23 paso 1), sin BD. Esperados desde spec-23:
// - "Paso 1": por semana, los entrantes de texto, cuántos terminaron en "no te entendí" y el %; cuántos llegaron al 3.º.
//   La muestra: el texto con los dígitos tapados y recortado, la fecha (solo el día), si era cliente, `destino_correcto`
//   vacío; sin waId, nombre ni teléfono.
// - "Paso 1: precisiones": (a) semana de lunes en hora de México, etiqueta YYYY-MM-DD; (b) el 3.º cuenta en los dos
//   lados; (c) cliente = tiene Credit; (d) y "(d) Exacto": 300 code points, "…" si se cortó (301), después de tapar;
//   (e) solo secuencias de 4 o más dígitos, un "#" por dígito.
// - "Decisiones" 2: la muestra son los más recientes, hasta 500 (literal), solo texto; los demás tipos cuentan en el
//   resumen con su columna. 5: antes del 2026-12-07 no se puede medir "llegó al 3.º".
import { describe, expect, it } from 'vitest';
import {
  toUnknownSampleCsvRows,
  toUnknownSampleRows,
  toUnknownSampleText,
  toUnknownSummaryCsvRows,
  toUnknownWeekSummaries
} from '../mappers/unknownReport.mapper.js';
import type { UnknownReplyLean } from '../types/unknownReport.types.js';
import type { ReplyOnInput } from './helpers/unknownReportTest.types.js';

const EMPTY_INCOMING = { incomingDays: [] };

/** Un "no te entendí" que respondió a un texto, ese día; sin 3.º y de quien no es cliente salvo que se diga. */
function replyOn(input: ReplyOnInput): UnknownReplyLean {
  return { day: input.day, escalated: false, incomingType: 'text', incomingText: 'quiero info', isClient: false, ...input.overrides };
}

describe('toUnknownWeekSummaries · por semana (lunes, hora de México)', () => {
  it('lunes a domingo van a la misma semana, etiquetada con su lunes; el % es sobre los entrantes de texto', () => {
    const data = {
      incomingDays: [{ _id: '2026-12-07', count: 2 }, { _id: '2026-12-13', count: 1 }],
      replies: [replyOn({ day: '2026-12-13' })]
    };
    expect(toUnknownWeekSummaries({ data })).toStrictEqual([{
      week: '2026-12-07', incomingTexts: 3, unknownTotal: 1, unknownFromText: 1, unknownFromOtherType: 0, unknownWithoutIncoming: 0,
      unknownPercent: 33.3, escalated: 0
    }]);
  });

  it('el 3.º cuenta en "no te entendí" y en "llegaron al 3.º"', () => {
    const data = { incomingDays: [{ _id: '2026-12-08', count: 4 }], replies: [replyOn({ day: '2026-12-08' }), replyOn({ day: '2026-12-08', overrides: { escalated: true } })] };
    const [week] = toUnknownWeekSummaries({ data });
    expect([week?.unknownTotal, week?.unknownFromText, week?.escalated, week?.unknownPercent]).toStrictEqual([2, 2, 1, 50]);
  });

  it('antes de la semana del 2026-12-07 "llegaron al 3.º" no se puede medir (null); desde esa semana, 0', () => {
    const data = { incomingDays: [{ _id: '2026-12-06', count: 1 }, { _id: '2026-12-07', count: 1 }], replies: [] };
    expect(toUnknownWeekSummaries({ data }).map((week) => [week.week, week.escalated])).toStrictEqual([['2026-11-30', null], ['2026-12-07', 0]]);
  });

  it('respondió a otro tipo o a nada en la ventana → cuentan en el total y en su columna, no en el % de textos', () => {
    const data = {
      incomingDays: [{ _id: '2026-12-08', count: 2 }],
      replies: [replyOn({ day: '2026-12-08', overrides: { incomingType: 'image', incomingText: '' } }), replyOn({ day: '2026-12-08', overrides: { incomingType: null, incomingText: null } })]
    };
    expect(toUnknownWeekSummaries({ data })).toStrictEqual([{
      week: '2026-12-07', incomingTexts: 2, unknownTotal: 2, unknownFromText: 0, unknownFromOtherType: 1, unknownWithoutIncoming: 1,
      unknownPercent: 0, escalated: 0
    }]);
  });

  it('semanas de la más antigua a la más reciente; sin entrantes de texto el % es null', () => {
    const data = { incomingDays: [{ _id: '2026-12-15', count: 1 }], replies: [replyOn({ day: '2026-12-01', overrides: { incomingType: null, incomingText: null } })] };
    expect(toUnknownWeekSummaries({ data }).map((week) => [week.week, week.unknownPercent])).toStrictEqual([['2026-11-30', null], ['2026-12-14', 0]]);
  });
});

describe('toUnknownSampleText · tapar y recortar', () => {
  it.each([
    ['Mi crédito 123456 y 2 fotos', 'Mi crédito ###### y 2 fotos'],
    ['a las 5, son 123 pesos', 'a las 5, son 123 pesos'],
    ['mi tel 4771234567', 'mi tel ##########'],
    ['CR1234', 'CR####']
  ])('%j → %j (solo secuencias de 4 o más)', (text, sample) => {
    expect(toUnknownSampleText({ text })).toBe(sample);
  });

  it('300 code points exactos → igual; 301 → los primeros 300 más "…" (301 en total)', () => {
    expect(toUnknownSampleText({ text: 'a'.repeat(300) })).toBe('a'.repeat(300));
    expect(toUnknownSampleText({ text: 'a'.repeat(301) })).toBe(`${'a'.repeat(300)}…`);
  });

  it('se cuentan code points: 301 emojis → 300 emojis completos más "…"', () => {
    expect(toUnknownSampleText({ text: '😀'.repeat(301) })).toBe(`${'😀'.repeat(300)}…`);
  });

  it('se recorta después de tapar: 4 dígitos + 297 letras (301) → "####" + 296 letras + "…"', () => {
    expect(toUnknownSampleText({ text: `1234${'a'.repeat(297)}` })).toBe(`####${'a'.repeat(296)}…`);
  });
});

describe('toUnknownSampleRows · la muestra', () => {
  it('solo los que respondieron a un texto no vacío; en el orden que llegan (más recientes primero); sin waId', () => {
    const replies = [
      replyOn({ day: '2026-12-09', overrides: { incomingText: 'segundo 12345', isClient: true } }),
      replyOn({ day: '2026-12-08', overrides: { incomingType: 'image', incomingText: '' } }),
      replyOn({ day: '2026-12-08', overrides: { incomingText: '   ' } }),
      replyOn({ day: '2026-12-08', overrides: { incomingType: null, incomingText: null } }),
      replyOn({ day: '2026-12-07', overrides: { incomingText: 'primero' } })
    ];
    expect(toUnknownSampleRows({ replies })).toStrictEqual([
      { day: '2026-12-09', text: 'segundo #####', isClient: true },
      { day: '2026-12-07', text: 'primero', isClient: false }
    ]);
  });

  it('tope de 500 filas: con 501 quedan las 500 primeras (las más recientes)', () => {
    const replies = Array.from({ length: 501 }, (_unused, index) => replyOn({ day: '2026-12-08', overrides: { incomingText: `m${index}` } }));
    const rows = toUnknownSampleRows({ replies });
    expect([rows.length, rows[0]?.text, rows[499]?.text]).toStrictEqual([500, 'm0', 'm499']);
  });
});

describe('los CSV del reporte', () => {
  it('la muestra: encabezado y una fila por mensaje (día, texto tapado, sí/no, destino_correcto vacío), sin waId', () => {
    const data = { ...EMPTY_INCOMING, replies: [replyOn({ day: '2026-12-08', overrides: { incomingText: 'mi crédito 123456', isClient: true } }), replyOn({ day: '2026-12-07' })] };
    expect(toUnknownSampleCsvRows({ data })).toStrictEqual([
      ['fecha', 'texto', 'cliente', 'destino_correcto'],
      ['2026-12-08', 'mi crédito ######', 'sí', ''],
      ['2026-12-07', 'quiero info', 'no', '']
    ]);
  });

  it('el resumen: notas, fila vacía, encabezado y una fila por semana (% y "llegaron al 3.º" vacíos si no aplican)', () => {
    const data = { incomingDays: [{ _id: '2026-12-01', count: 0 }, { _id: '2026-12-08', count: 2 }], replies: [replyOn({ day: '2026-12-08' })] };
    const rows = toUnknownSummaryCsvRows({ data });
    const header = rows.findIndex((row) => row[0] === 'semana (lunes)');
    expect(rows[header - 1]).toStrictEqual([]);
    expect(rows.slice(header)).toStrictEqual([
      ['semana (lunes)', 'entrantes de texto', 'no entendí (total)', 'no entendí a un texto', '% de los textos', 'no entendí a otro tipo', 'no entendí sin entrante en 10 min', 'llegaron al 3.º'],
      ['2026-11-30', 0, 0, 0, '', 0, 0, ''],
      ['2026-12-07', 2, 1, 1, 50, 0, 0, 0]
    ]);
    expect(rows.slice(0, header - 1).flat().join(' ')).toContain('2026-12-07');
  });
});
