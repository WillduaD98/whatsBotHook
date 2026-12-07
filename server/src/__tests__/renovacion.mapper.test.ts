// Tests de las reglas duras de la renovación (PILOTO_DROGA_DEL_PAGO.md §3): el monto nunca supera el límite,
// el plazo siempre es uno autorizado del cliente, y antes de agendar se revalida todo contra el perfil en BD.
import { describe, it, expect } from 'vitest';
import {
  buildRenewalRequest,
  clientTerms,
  isRenewalAuthorized,
  readRenewalSlots,
  termFromOption,
  validateAmount
} from '../mappers/renovacion.mapper';
import type { RenewalClientProfile } from '../types/renovacion.types';

// Perfil del ejemplo del spec: límite $10,000, plazos 4/8/12/16, tasa flat 2.5% semanal.
const maria: RenewalClientProfile = {
  numeroCredito: '10483',
  limite: 10000,
  plazos: [4, 8, 12, 16],
  tasaSemanal: 0.025,
  racha: 7,
  nivel: 2
};

describe('isRenewalAuthorized (§8.2: límite 0 = NO RENOVACIÓN)', () => {
  it('límite mayor a 0 con plazos → hay renovación', () => {
    expect(isRenewalAuthorized({ client: maria })).toBe(true);
  });

  it('límite 0 → no hay renovación, aunque tenga plazos', () => {
    expect(isRenewalAuthorized({ client: { ...maria, limite: 0 } })).toBe(false);
  });

  it('sin ningún plazo autorizado no hay nada que ofrecer', () => {
    expect(isRenewalAuthorized({ client: { ...maria, plazos: [] } })).toBe(false);
  });
});

describe('validateAmount', () => {
  it.each([['8000', 8000], ['8,000', 8000], ['$8,000', 8000], ['10000', 10000]])('"%s" dentro del límite → %d', (raw, amount) => {
    expect(validateAmount({ rawAmount: raw, limit: maria.limite })).toEqual({ ok: true, amount });
  });

  it('un peso arriba del límite se rechaza', () => {
    expect(validateAmount({ rawAmount: '10001', limit: maria.limite })).toEqual({ ok: false, reason: 'ABOVE_LIMIT' });
  });

  it.each([['hola'], [''], ['0'], ['-500']])('"%s" no es un monto válido', (raw) => {
    expect(validateAmount({ rawAmount: raw, limit: maria.limite })).toEqual({ ok: false, reason: 'NOT_A_NUMBER' });
  });
});

describe('clientTerms / termFromOption', () => {
  const beto: RenewalClientProfile = { ...maria, limite: 6000, plazos: [12, 4, 8, 4] };

  it('la lista solo muestra los plazos del cliente, sin repetidos y en orden', () => {
    expect(clientTerms({ client: beto })).toEqual([4, 8, 12]);
  });

  it('toca un plazo suyo → ese plazo', () => {
    expect(termFromOption({ optionId: 'RENOV_PLAZO_8', client: beto })).toBe(8);
  });

  it('un plazo permitido en general pero que NO es del cliente se rechaza (16 para quien solo tiene 4/8/12)', () => {
    expect(termFromOption({ optionId: 'RENOV_PLAZO_16', client: beto })).toBeNull();
  });

  it('un id que no es de la lista de plazos se rechaza', () => {
    expect(termFromOption({ optionId: 'RENOV_CALCULAR', client: beto })).toBeNull();
    expect(termFromOption({ optionId: undefined, client: beto })).toBeNull();
  });
});

describe('buildRenewalRequest (guardrail antes de agendar)', () => {
  it('monto y plazo válidos → solicitud con la cuota recalculada (8,000 a 8 semanas = 1,200/semana)', () => {
    expect(buildRenewalRequest({ slots: { amount: 8000, termWeeks: 8 }, client: maria })).toEqual({
      amount: 8000,
      termWeeks: 8,
      weeklyPayment: 1200
    });
  });

  it('si el límite bajó desde que el cliente escribió el monto, no se agenda', () => {
    expect(buildRenewalRequest({ slots: { amount: 8000, termWeeks: 8 }, client: { ...maria, limite: 5000 } })).toBeNull();
  });

  it('si el plazo ya no está autorizado para el cliente, no se agenda', () => {
    expect(buildRenewalRequest({ slots: { amount: 8000, termWeeks: 16 }, client: { ...maria, plazos: [4, 8] } })).toBeNull();
  });

  it('sin monto o sin plazo guardado, no se agenda', () => {
    expect(buildRenewalRequest({ slots: { amount: 8000 }, client: maria })).toBeNull();
    expect(buildRenewalRequest({ slots: { termWeeks: 8 }, client: maria })).toBeNull();
  });
});

describe('readRenewalSlots', () => {
  it('toma monto y plazo válidos de conv.slots.renovacion', () => {
    expect(readRenewalSlots({ slots: { renovacion: { monto: 8000, plazoSemanas: 8 } } })).toEqual({ amount: 8000, termWeeks: 8 });
  });

  it('ignora un plazo que no es de los permitidos y valores de otro tipo', () => {
    expect(readRenewalSlots({ slots: { renovacion: { monto: '8000', plazoSemanas: 6 } } })).toEqual({});
  });

  it('sin slots o sin renovacion → vacío', () => {
    expect(readRenewalSlots({ slots: undefined })).toEqual({});
    expect(readRenewalSlots({ slots: { cliente: { numeroCredito: '1' } } })).toEqual({});
  });

  // spec-12 ronda 5d (WD: "1.- si"): readRenewalSlots pasa a Zod sin cambiar conducta. Se fija campo por campo lo
  // que hoy se conserva; toStrictEqual para que un campo inválido no aparezca ni como `undefined`.
  it.each([
    { label: 'plazo no permitido', plazoSemanas: 6 },
    { label: 'plazo como texto', plazoSemanas: '8' },
    { label: 'plazo null', plazoSemanas: null }
  ])('monto válido y $label → se conserva solo el monto', ({ plazoSemanas }) => {
    expect(readRenewalSlots({ slots: { renovacion: { monto: 8000, plazoSemanas } } })).toStrictEqual({ amount: 8000 });
  });

  it.each([
    { label: 'monto como texto', monto: '8000' },
    { label: 'monto null', monto: null },
    { label: 'monto objeto', monto: { valor: 8000 } }
  ])('plazo válido y $label → se conserva solo el plazo', ({ monto }) => {
    expect(readRenewalSlots({ slots: { renovacion: { monto, plazoSemanas: 8 } } })).toStrictEqual({ termWeeks: 8 });
  });

  it.each([
    { label: 'renovacion de texto', renovacion: 'basura' },
    { label: 'renovacion numérica', renovacion: 42 },
    { label: 'renovacion null', renovacion: null },
    { label: 'renovacion arreglo', renovacion: [8000, 8] },
    { label: 'renovacion vacía', renovacion: {} },
    { label: 'todo basura', renovacion: { monto: 'x', plazoSemanas: 'y' } }
  ])('$label → sin datos y no truena', ({ renovacion }) => {
    expect(readRenewalSlots({ slots: { renovacion } })).toStrictEqual({});
  });

  it('campos de más en renovacion se ignoran', () => {
    expect(readRenewalSlots({ slots: { renovacion: { monto: 8000, plazoSemanas: 8, cuota: 1200 } } })).toStrictEqual({ amount: 8000, termWeeks: 8 });
  });

  // El flujo solo guarda montos que ya pasaron validateAmount (número > 0 y ≤ límite), con o sin centavos.
  it('monto con centavos → se conserva tal cual', () => {
    expect(readRenewalSlots({ slots: { renovacion: { monto: 8000.5 } } })).toStrictEqual({ amount: 8000.5 });
  });
});
