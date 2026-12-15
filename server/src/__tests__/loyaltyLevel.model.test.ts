// Los modelos del nivel (spec-55 E1), sin BD: se valida con el schema real (`validateSync`). Esperados del spec:
// - ClienteCredito.nivel: entero desde 1 y SIN tope ("Bordes del tope y la siembra": el modelo no lleva máximo; E3 sube
//   el nivel por renovación). Un perfil en el 25 es válido; antes solo 1–4 (cambio declarado). spec-56 E1a R3 (cambio
//   declarado): el modelo solo pone el piso de 1 (`min`); 1.5 ya no es inválido aquí, lo rechaza la entrada (CSV,
//   clienteCreditoCsv.mapper.test.ts).
// - LoyaltyLevel: número entero desde 1 y único (el índice es la guarda de la siembra); la recompensa vacía es "".
import { describe, expect, it } from 'vitest';
import { ClienteCredito } from '../models/ClienteCredito.js';
import { LoyaltyLevel } from '../models/LoyaltyLevel.js';

/** Perfil completo salvo el nivel. */
const PROFILE = { waId: '525512345678', numeroCredito: '10483', limite: 10000, plazos: [4, 8] };

describe('ClienteCredito · nivel', () => {
  it.each([1, 4, 5, 24, 25, 100])('nivel %j → válido', (nivel) => {
    expect(new ClienteCredito({ ...PROFILE, nivel }).validateSync()?.errors.nivel).toBeUndefined();
  });

  it.each([0, -1])('nivel %j → inválido', (nivel) => {
    expect(new ClienteCredito({ ...PROFILE, nivel }).validateSync()?.errors.nivel).toBeDefined();
  });

  it('sin nivel → empieza en 1', () => {
    expect(new ClienteCredito(PROFILE).nivel).toBe(1);
  });
});

describe('LoyaltyLevel', () => {
  it('número 25, nombre y sin recompensa → válido, recompensa ""', () => {
    const level = new LoyaltyLevel({ number: 25, name: 'Leyenda' });
    expect([level.validateSync(), level.reward]).toStrictEqual([undefined, '']);
  });

  it.each([0, 1.5])('número %j → inválido', (number) => {
    expect(new LoyaltyLevel({ number, name: 'X' }).validateSync()?.errors.number).toBeDefined();
  });

  it('sin nombre → inválido', () => {
    expect(new LoyaltyLevel({ number: 2 }).validateSync()?.errors.name).toBeDefined();
  });

  it('el número es único (el índice que frena una siembra doble)', () => {
    expect(LoyaltyLevel.schema.path('number').options.unique).toBe(true);
  });
});
