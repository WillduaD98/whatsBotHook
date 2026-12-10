// Tests del CSV de Créditos (PILOTO_DROGA_DEL_PAGO.md §8.1; spec-03b 2c-1, nombres en inglés por D-b). Reglas:
// - "4,8,12" sin comillas debe llegar completo a `plazos`, y ninguna coma de más puede recorrer valores a otra
//   columna en silencio: la fila se rechaza.
// - El encabezado se reconoce sin importar acentos, mayúsculas, espacios, `_` ni `-`; las 4 columnas del catálogo
//   (numeroCredito, nombre, clabe, referencia) son obligatorias y se reportan las que faltan; las desconocidas se
//   ignoran.
// - CSV vacío → "El CSV está vacío"; faltan obligatorias → "Encabezados faltantes: a, b" (los mensajes 400 de hoy).
// - El resumen que ve el panel numera los errores por la fila real del CSV y suma las filas rechazadas por formato
//   solo al catálogo (el piloto nunca las recibió).
import { describe, it, expect } from 'vitest';
import {
  adjustCsvSummary,
  alignCsvRow,
  prepareCsvRows,
  readCreditsCsv,
  readCsvHeader,
  toCreditsCsvUploadSummary
} from '../mappers/creditsCsv.mapper';
import type { CreditsCsvColumn } from '../types/creditsCsv.types';

const columns: CreditsCsvColumn[] = [
  'numeroCredito', 'nombre', 'clabe', 'referencia', 'waId', 'limite', 'plazos', 'nivel', 'racha', 'renovaciones'
];
const EXTRA_COLUMN_REASON = 'La fila tiene 1 columna(s) de más: revisa que ningún campo (ej. nombre) lleve comas';

describe('alignCsvRow', () => {
  it('fila con el mismo número de columnas queda igual', () => {
    const cells = ['10483', 'María López', '0121', 'REF1', '525512345678', '10000', '4|8|12', '2', '7', '1'];
    expect(alignCsvRow({ columns, cells })).toEqual({ ok: true, cells });
  });

  it('"4,8,12" sin comillas se junta en plazos y nivel/racha/renovaciones quedan en su lugar', () => {
    const cells = ['10483', 'María López', '0121', 'REF1', '525512345678', '10000', '4', '8', '12', '2', '7', '1'];
    expect(alignCsvRow({ columns, cells })).toEqual({
      ok: true,
      cells: ['10483', 'María López', '0121', 'REF1', '525512345678', '10000', '4|8|12', '2', '7', '1']
    });
  });

  it('nombre con coma sin comillas (columnas de más que no son plazos) → fila rechazada', () => {
    const cells = ['10483', 'López', ' María', '0121', 'REF1', '525512345678', '10000', '4|8', '2', '7', '1'];
    expect(alignCsvRow({ columns, cells })).toEqual({ ok: false, reason: EXTRA_COLUMN_REASON });
  });

  it('nombre con coma y columnas del piloto vacías también se rechaza (no se recortan celdas vacías de más)', () => {
    const cells = ['10517', 'Ruiz', ' Alberto', '0121', 'REF2', '', '', '', '', '', ''];
    expect(alignCsvRow({ columns, cells }).ok).toBe(false);
  });

  it('sin columna plazos en el encabezado, cualquier columna de más se rechaza', () => {
    const creditOnly: CreditsCsvColumn[] = ['numeroCredito', 'nombre', 'clabe', 'referencia'];
    expect(alignCsvRow({ columns: creditOnly, cells: ['1', 'A', 'B', 'C', 'D'] }).ok).toBe(false);
  });
});

describe('prepareCsvRows', () => {
  it('separa filas válidas de rechazadas y recuerda la fila original de cada una', () => {
    const result = prepareCsvRows({
      columns,
      dataRows: [
        ['1', 'Ana', 'C1', 'R1', '525500000001', '5000', '4', '8', '', '', ''],
        ['2', 'Ruiz', ' Alberto', 'C2', 'R2', '', '', '', '', '', ''],
        ['3', 'Luis', 'C3', 'R3', '', '', '', '', '', '']
      ]
    });

    expect(result.rows.map((row) => row.numeroCredito)).toEqual(['1', '3']);
    expect(result.rows[0]?.plazos).toBe('4|8');
    expect(result.originalRowIndexes).toEqual([0, 2]);
    expect(result.formatErrors).toEqual([{ fila: 1, motivo: EXTRA_COLUMN_REASON }]);
  });

  it('una columna desconocida del encabezado (null) se ignora en la fila', () => {
    const result = prepareCsvRows({ columns: ['numeroCredito', null, 'nombre'], dataRows: [['7', 'basura', 'Eva']] });
    expect(result.rows).toEqual([{ numeroCredito: '7', nombre: 'Eva' }]);
  });
});

describe('readCsvHeader', () => {
  it.each([
    ['Número Crédito', 'numeroCredito'],
    [' numero_credito ', 'numeroCredito'],
    ['NUMERO-CREDITO', 'numeroCredito'],
    ['Referencia', 'referencia'],
    ['wa_id', 'waId'],
    ['Límite', 'limite']
  ])('encabezado %j → columna %j', (header, column) => {
    const outcome = readCsvHeader({ headerRow: ['numeroCredito', 'nombre', 'clabe', 'referencia', header] });
    expect(outcome).toEqual({ ok: true, columns: ['numeroCredito', 'nombre', 'clabe', 'referencia', column] });
  });

  // spec-16 regla 5: `NumeroWhatsapp` se reconoce con `toCsvHeaderKey`, como los demás.
  it.each(['NumeroWhatsapp', 'numero_whatsapp', 'Número WhatsApp'])('encabezado %j → columna numeroWhatsapp', (header) => {
    const outcome = readCsvHeader({ headerRow: ['numeroCredito', 'nombre', 'clabe', 'referencia', header] });
    expect(outcome).toEqual({ ok: true, columns: ['numeroCredito', 'nombre', 'clabe', 'referencia', 'numeroWhatsapp'] });
  });

  // spec-18 "Precisiones": "Fecha de pago" → `fechadepago` (también `fechapago`) y "Monto" → `monto`, con toCsvHeaderKey.
  it.each([
    ['Fecha de pago', 'fechaPago'],
    ['FECHA_PAGO', 'fechaPago'],
    ['fecha-de-pago', 'fechaPago'],
    ['Monto', 'monto']
  ])('encabezado %j → columna %j', (header, column) => {
    const outcome = readCsvHeader({ headerRow: ['numeroCredito', 'nombre', 'clabe', 'referencia', header] });
    expect(outcome).toEqual({ ok: true, columns: ['numeroCredito', 'nombre', 'clabe', 'referencia', column] });
  });

  it('columnas desconocidas quedan como null en su posición', () => {
    expect(readCsvHeader({ headerRow: ['Sucursal', 'Número Crédito', 'Nombre', 'CLABE', 'Referencia'] })).toEqual({
      ok: true,
      columns: [null, 'numeroCredito', 'nombre', 'clabe', 'referencia']
    });
  });

  it('reporta las obligatorias que faltan, en el orden del catálogo', () => {
    expect(readCsvHeader({ headerRow: ['Referencia', 'Nombre', 'waId'] })).toEqual({
      ok: false,
      missing: ['numeroCredito', 'clabe']
    });
  });

  it('sin ningún encabezado conocido faltan las 4', () => {
    expect(readCsvHeader({ headerRow: ['a', 'b'] })).toEqual({
      ok: false,
      missing: ['numeroCredito', 'nombre', 'clabe', 'referencia']
    });
  });
});

describe('readCreditsCsv', () => {
  it.each(['', '\n\n', '\r\n'])('CSV sin filas (%j) → "El CSV está vacío"', (text) => {
    expect(readCreditsCsv({ text })).toEqual({ ok: false, message: 'El CSV está vacío' });
  });

  it('faltan obligatorias → "Encabezados faltantes: ..." con las que faltan', () => {
    expect(readCreditsCsv({ text: 'Número Crédito,Nombre\n1,Ana' })).toEqual({
      ok: false,
      message: 'Encabezados faltantes: clabe, referencia'
    });
  });

  it('CSV completo → filas preparadas por columna con su fila original y las rechazadas por formato', () => {
    const text = 'Número Crédito,Nombre,CLABE,Referencia\nCR-1,Ana,C1,R1\n2,Ruiz, Alberto,C2,R2\n3,Luis,C3,R3';
    expect(readCreditsCsv({ text })).toEqual({
      ok: true,
      prepared: {
        rows: [
          { numeroCredito: 'CR-1', nombre: 'Ana', clabe: 'C1', referencia: 'R1' },
          { numeroCredito: '3', nombre: 'Luis', clabe: 'C3', referencia: 'R3' }
        ],
        originalRowIndexes: [0, 2],
        formatErrors: [{ fila: 1, motivo: EXTRA_COLUMN_REASON }]
      }
    });
  });
});

describe('adjustCsvSummary', () => {
  it('regresa los errores a la fila real del CSV y suma las rechazadas por formato', () => {
    const summary = { recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 1, motivo: 'clabe requerida' }] };
    const adjusted = adjustCsvSummary({
      summary,
      originalRowIndexes: [0, 2],
      formatErrors: [{ fila: 1, motivo: 'columnas de más' }]
    });

    expect(adjusted).toEqual({
      recibidos: 3,
      insertados: 1,
      actualizados: 0,
      omitidos: 2,
      errores: [
        { fila: 1, motivo: 'columnas de más' },
        { fila: 2, motivo: 'clabe requerida' }
      ]
    });
  });
});

describe('toCreditsCsvUploadSummary', () => {
  it('el catálogo suma las rechazadas por formato; el piloto solo regresa sus errores a la fila real', () => {
    const summary = toCreditsCsvUploadSummary({
      prepared: { rows: [{}, {}], originalRowIndexes: [0, 2], formatErrors: [{ fila: 1, motivo: EXTRA_COLUMN_REASON }] },
      // spec-41: el catálogo trae cuántos créditos conservaron su pago ya cubierto; el reporte lo lleva tal cual.
      credits: { recibidos: 2, insertados: 2, actualizados: 0, omitidos: 0, keptCoveredPayments: 2, keptProgress: 1, errores: [] },
      piloto: { recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 1, motivo: 'waId inválido' }] }
    });

    expect(summary).toStrictEqual({
      recibidos: 3,
      insertados: 2,
      actualizados: 0,
      omitidos: 1,
      keptCoveredPayments: 2,
      // spec-42: los créditos a los que se les dejó el avance del sistema.
      keptProgress: 1,
      errores: [{ fila: 1, motivo: EXTRA_COLUMN_REASON }],
      piloto: { recibidos: 2, insertados: 1, actualizados: 0, omitidos: 1, errores: [{ fila: 2, motivo: 'waId inválido' }] }
    });
  });
});
