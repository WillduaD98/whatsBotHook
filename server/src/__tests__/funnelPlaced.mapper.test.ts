// Monto autorizado y frecuencia al pasar a "Crédito colocado" (spec-46), piezas puras: el body de "Mover a…", la
// escritura del movimiento y lo que ve la ficha. Esperados desde el spec ("Qué hace", "Reglas" y las decisiones):
// - los dos datos son obligatorios con to = CREDITO_COLOCADO y prohibidos con cualquier otra etapa (400 genérico);
// - monto entero > 0 y ≤ 500000 (PLACED_AMOUNT_MAX); frecuencia SEMANAL o DIARIO;
// - se escriben en la misma escritura del movimiento; volver a colocar sobrescribe; salir de Colocado no los borra;
// - la ficha trae { amount, frequency } mientras existan los dos, aunque ya no esté en Colocado; si no, null.
import { describe, expect, it } from 'vitest';
import { placedDataOf, toFunnelStageUpdate } from '../mappers/funnel.mapper.js';
import { toFunnelPlacedDto } from '../mappers/funnelDetail.mapper.js';
import { toFunnelMoveBody } from '../mappers/funnelDto.mapper.js';
import { leadAt } from './helpers/funnelFixtures.js';

const INVALID_DATA = { status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' };
const TO_PLACED = { from: 'APROBADO', to: 'CREDITO_COLOCADO' };
const NOW = new Date('2026-12-10T18:00:00.000Z');

describe('toFunnelMoveBody · monto y frecuencia', () => {
  it.each([
    { placedAmount: 15000, placedFrequency: 'SEMANAL' },
    { placedAmount: 1, placedFrequency: 'DIARIO' },
    { placedAmount: 500000, placedFrequency: 'SEMANAL' }
  ])('a Crédito colocado con $placedAmount y $placedFrequency → se acepta', (placed) => {
    expect(toFunnelMoveBody({ body: { ...TO_PLACED, ...placed } })).toStrictEqual({ ...TO_PLACED, ...placed });
  });

  it.each([
    { label: 'sin los dos', body: TO_PLACED },
    { label: 'sin frecuencia', body: { ...TO_PLACED, placedAmount: 15000 } },
    { label: 'sin monto', body: { ...TO_PLACED, placedFrequency: 'SEMANAL' } },
    { label: 'monto 0', body: { ...TO_PLACED, placedAmount: 0, placedFrequency: 'SEMANAL' } },
    { label: 'monto negativo', body: { ...TO_PLACED, placedAmount: -1, placedFrequency: 'SEMANAL' } },
    { label: 'monto con decimales', body: { ...TO_PLACED, placedAmount: 15000.5, placedFrequency: 'SEMANAL' } },
    { label: 'monto 500001 (pasa el tope)', body: { ...TO_PLACED, placedAmount: 500001, placedFrequency: 'SEMANAL' } },
    { label: 'monto como texto', body: { ...TO_PLACED, placedAmount: '15000', placedFrequency: 'SEMANAL' } },
    { label: 'frecuencia en minúsculas', body: { ...TO_PLACED, placedAmount: 15000, placedFrequency: 'semanal' } },
    { label: 'frecuencia que no existe', body: { ...TO_PLACED, placedAmount: 15000, placedFrequency: 'MENSUAL' } },
    { label: 'frecuencia vacía', body: { ...TO_PLACED, placedAmount: 15000, placedFrequency: '' } },
    { label: 'monto con otra etapa', body: { from: 'EN_ANALISIS', to: 'APROBADO', placedAmount: 15000 } },
    { label: 'frecuencia con otra etapa', body: { from: 'EN_ANALISIS', to: 'APROBADO', placedFrequency: 'DIARIO' } },
    { label: 'los dos con Perdido', body: { from: 'CREDITO_COLOCADO', to: 'PERDIDO', lostReason: 'DESISTIO', placedAmount: 15000, placedFrequency: 'DIARIO' } }
  ])('$label → 400 datos inválidos', ({ body }) => {
    expect(() => toFunnelMoveBody({ body })).toThrow(expect.objectContaining(INVALID_DATA));
  });
});

describe('placedDataOf · los dos datos o ninguno', () => {
  it('con los dos → { placedAmount, placedFrequency }', () => {
    expect(placedDataOf({ placedAmount: 15000, placedFrequency: 'SEMANAL' })).toStrictEqual({ placedAmount: 15000, placedFrequency: 'SEMANAL' });
  });

  it('sin ellos → undefined', () => {
    expect(placedDataOf({})).toBeUndefined();
  });
});

describe('toFunnelStageUpdate · el monto y la frecuencia en la misma escritura', () => {
  it('a Crédito colocado → el $set lleva la etapa, desde cuándo, el monto y la frecuencia', () => {
    const placed = { placedAmount: 15000, placedFrequency: 'SEMANAL' as const };
    expect(toFunnelStageUpdate({ lead: leadAt({ stage: 'APROBADO' }), to: 'CREDITO_COLOCADO', lostReason: undefined, now: NOW, placed })).toStrictEqual({
      $set: { stage: 'CREDITO_COLOCADO', stageEnteredAt: NOW, placedAmount: 15000, placedFrequency: 'SEMANAL' },
      $unset: { lostReason: 1, stageBeforeLost: 1 }
    });
  });

  it('volver a colocar (desde Perdido) con otros datos → los sobrescribe', () => {
    const lead = { ...leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CREDITO_COLOCADO' }), placedAmount: 15000, placedFrequency: 'SEMANAL' as const };
    const placed = { placedAmount: 20000, placedFrequency: 'DIARIO' as const };
    expect(toFunnelStageUpdate({ lead, to: 'CREDITO_COLOCADO', lostReason: undefined, now: NOW, placed }).$set).toMatchObject({ placedAmount: 20000, placedFrequency: 'DIARIO' });
  });

  it.each([
    { label: 'a Aprobado', to: 'APROBADO' as const, lostReason: undefined },
    { label: 'a Perdido', to: 'PERDIDO' as const, lostReason: 'DESISTIO' as const }
  ])('salir de Colocado ($label) → la escritura no toca el monto ni la frecuencia', ({ to, lostReason }) => {
    const lead = { ...leadAt({ stage: 'CREDITO_COLOCADO' }), placedAmount: 15000, placedFrequency: 'SEMANAL' as const };
    const update = toFunnelStageUpdate({ lead, to, lostReason, now: NOW });
    expect(JSON.stringify(update)).not.toMatch(/placed/);
  });
});

describe('toFunnelStageUpdate · a Crédito colocado sin los datos', () => {
  it('→ lanza: es un error nuestro (el body ya los exige), igual que Perdido sin motivo', () => {
    expect(() => toFunnelStageUpdate({ lead: leadAt({ stage: 'APROBADO' }), to: 'CREDITO_COLOCADO', lostReason: undefined, now: NOW }))
      .toThrow('Movimiento a CREDITO_COLOCADO sin monto o frecuencia');
  });
});

describe('toFunnelPlacedDto · lo que ve la ficha', () => {
  it('con los dos → { amount, frequency }', () => {
    const lead = { ...leadAt({ stage: 'CREDITO_COLOCADO' }), placedAmount: 15000, placedFrequency: 'SEMANAL' as const };
    expect(toFunnelPlacedDto({ lead })).toStrictEqual({ amount: 15000, frequency: 'SEMANAL' });
  });

  it('ya salió de Colocado (los datos se quedan) → los sigue mostrando', () => {
    const lead = { ...leadAt({ stage: 'APROBADO' }), placedAmount: 15000, placedFrequency: 'DIARIO' as const };
    expect(toFunnelPlacedDto({ lead })).toStrictEqual({ amount: 15000, frequency: 'DIARIO' });
  });

  it.each([
    { label: 'nunca se colocó', lead: leadAt({ stage: 'CALIFICANDO' }) },
    { label: 'le falta la frecuencia', lead: { ...leadAt({ stage: 'CREDITO_COLOCADO' }), placedAmount: 15000 } },
    { label: 'no está en el embudo', lead: null }
  ])('$label → null', ({ lead }) => {
    expect(toFunnelPlacedDto({ lead })).toBeNull();
  });
});
