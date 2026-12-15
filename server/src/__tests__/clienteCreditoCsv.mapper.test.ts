// Tests del mapper que valida las columnas del piloto (ClienteCredito) en el CSV de créditos. spec-05 E1: nombres en
// inglés (hasPilotData, classifyPilotRows), el rechazo de una fila trae `reason` (el texto es el mismo) y la
// clasificación recuerda la fila original de cada perfil (para regresar a su fila los errores de BD, rareza #20).
// spec-33 (WD 2026-12-09: "la fuente de verdad es la que tenemos nosotros, no la del csv"; D5 y "Decisiones técnicas"):
// la columna `racha` se acepta y se ignora sin error; ya no entra al perfil ni cuenta como dato del piloto.
import { describe, it, expect } from 'vitest';
import {
  classifyPilotRows,
  hasPilotData,
  parseClienteCreditoCsvRow
} from '../mappers/clienteCreditoCsv.mapper';
import type { ClienteCreditoCsvRow } from '../types/clienteCredito.types';

const filaValida: ClienteCreditoCsvRow = {
  numeroCredito: '10483',
  waId: '525512345678',
  limite: '10000',
  plazos: '4|8|12|16',
  nivel: '2',
  racha: '7',
  renovaciones: '1'
};

describe('hasPilotData', () => {
  it('una fila con solo columnas de Credit no es del piloto', () => {
    expect(hasPilotData({ numeroCredito: '10483' })).toBe(false);
  });

  it('columnas del piloto vacías o con espacios no cuentan', () => {
    expect(hasPilotData({ numeroCredito: '10483', waId: '  ', limite: '' })).toBe(false);
  });

  it('basta una columna del piloto con valor', () => {
    expect(hasPilotData({ numeroCredito: '10483', limite: '6000' })).toBe(true);
  });

  it('spec-33: una fila que solo trae racha ya no es del piloto', () => {
    expect(hasPilotData({ numeroCredito: '10483', racha: '7' })).toBe(false);
  });
});

describe('parseClienteCreditoCsvRow', () => {
  it('fila completa → perfil con los valores del CSV', () => {
    expect(parseClienteCreditoCsvRow(filaValida)).toEqual({
      ok: true,
      input: {
        waId: '525512345678',
        numeroCredito: '10483',
        limite: 10000,
        plazos: [4, 8, 12, 16],
        nivel: 2,
        renovaciones: 1
      }
    });
  });

  it('waId con el "1" de 521 se guarda como lo guarda Conversation (52 + 10 dígitos)', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, waId: '5215512345678' });
    expect(result.ok && result.input.waId).toBe('525512345678');
  });

  it('waId sin lada de país (10 dígitos) se rechaza', () => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, waId: '5512345678' })).toEqual({
      ok: false,
      reason: 'waId inválido (usa 52 + 10 dígitos)'
    });
  });

  it('limite con $ y comas se lee como número', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, limite: '$10,000' });
    expect(result.ok && result.input.limite).toBe(10000);
  });

  it.each([['-500'], ['diez mil'], ['']])('limite "%s" se rechaza', (limite) => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, limite })).toEqual({
      ok: false,
      reason: 'limite debe ser un número mayor o igual a 0 (0 = sin renovación)'
    });
  });

  it('limite 0 = renovación no autorizada: se acepta y los plazos pueden ir vacíos', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, limite: '0', plazos: '' });
    expect(result.ok && result.input.limite).toBe(0);
    expect(result.ok && result.input.plazos).toEqual([]);
  });

  it('con limite mayor a 0, los plazos siguen siendo obligatorios', () => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, limite: '6000', plazos: '' })).toEqual({
      ok: false,
      reason: 'plazos inválidos (usa 4|8|12|16)'
    });
  });

  it('plazos desordenados y repetidos quedan únicos y en orden', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, plazos: '12;4 8|4' });
    expect(result.ok && result.input.plazos).toEqual([4, 8, 12]);
  });

  it.each([['6'], ['4|10'], ['']])('plazos "%s" fuera de 4/8/12/16 se rechazan', (plazos) => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, plazos })).toEqual({
      ok: false,
      reason: 'plazos inválidos (usa 4|8|12|16)'
    });
  });

  // spec-55 E1 (cambio declarado; WD: tope de 24 en lo que escribe una persona y el motivo literal): el nivel es un
  // entero de 1 a 24; antes era 1–4. spec-56 E1a R3 (Opción A): el modelo ya no rechaza 1.5, así que la entrada lo fija.
  it.each([['0'], ['-1'], ['1.5'], ['2.5'], ['abc'], ['25']])('nivel "%s" → se rechaza con el motivo de WD', (nivel) => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, nivel })).toEqual({
      ok: false,
      reason: 'nivel debe ser un entero de 1 a 24'
    });
  });

  it.each([['1', 1], ['5', 5], ['24', 24]])('nivel "%s" → entra al perfil como %j', (nivel, expected) => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, nivel })).toEqual({
      ok: true,
      input: { waId: '525512345678', numeroCredito: '10483', limite: 10000, plazos: [4, 8, 12, 16], nivel: expected, renovaciones: 1 }
    });
  });

  // spec-56 "Bordes de E1" 10 y "Bordes de E1b" 6: con la columna "Número de cliente", el perfil lo lleva en solo dígitos.
  it('con "Número de cliente" → el perfil lo lleva en solo dígitos', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, numeroCliente: '00-77' });
    expect(result.ok && result.input.numeroCliente).toBe('0077');
  });

  // spec-33 (cambio declarado): antes "racha no entera se rechaza"; ahora la racha no se lee.
  it.each([['siete'], ['-3'], ['99']])('racha "%s" → se ignora sin error; el perfil no la lleva', (racha) => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, racha })).toEqual({
      ok: true,
      input: { waId: '525512345678', numeroCredito: '10483', limite: 10000, plazos: [4, 8, 12, 16], nivel: 2, renovaciones: 1 }
    });
  });

  it('nivel, racha y renovaciones vacíos no se incluyen (no pisan lo que ya hay en BD)', () => {
    const result = parseClienteCreditoCsvRow({ ...filaValida, nivel: '', racha: '', renovaciones: '' });
    expect(result).toEqual({
      ok: true,
      input: { waId: '525512345678', numeroCredito: '10483', limite: 10000, plazos: [4, 8, 12, 16] }
    });
  });

  it('sin numeroCredito no se puede ligar al Credit → se rechaza', () => {
    expect(parseClienteCreditoCsvRow({ ...filaValida, numeroCredito: '' })).toEqual({
      ok: false,
      reason: 'NumeroCredito vacío o inválido'
    });
  });
});

describe('classifyPilotRows', () => {
  it('ignora filas sin datos del piloto, reporta errores con el índice de la fila y recuerda la fila de cada perfil', () => {
    const rows: ClienteCreditoCsvRow[] = [
      filaValida,
      { numeroCredito: '10517' },
      { ...filaValida, waId: '525599998888', plazos: '6' }
    ];

    expect(classifyPilotRows({ rows })).toEqual({
      received: 2,
      rowIndexByOperation: [0],
      profiles: [
        {
          waId: '525512345678',
          numeroCredito: '10483',
          limite: 10000,
          plazos: [4, 8, 12, 16],
          nivel: 2,
          renovaciones: 1
        }
      ],
      errores: [{ fila: 2, motivo: 'plazos inválidos (usa 4|8|12|16)' }]
    });
  });
});
