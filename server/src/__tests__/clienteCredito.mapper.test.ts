// Guards de las listas de crédito (mappers/clienteCredito.mapper.ts; antes en shared/clienteCredito.constants.ts).
// spec-15 les quita el `as`; este test fija que siguen aceptando solo los valores de la lista. Esperados literales (§4):
// - Plazos 4, 8, 12 y 16 semanas: spec-12 (un CAT "por cada plazo de PLAZOS_SEMANAS (4, 8, 12 y 16)") y la regla de la
//   carga de clientes ("plazos inválidos (usa 4|8|12|16)").
// spec-55 E1 (cambio declarado): el nivel ya no es una lista 1–4; sus casos pasan a loyaltyLevel.test.ts
// (`isLoyaltyLevelNumber`).
import { describe, expect, it } from 'vitest';
import { isPlazoSemanas } from '../mappers/clienteCredito.mapper.js';

describe('isPlazoSemanas', () => {
  it.each([4, 8, 12, 16])('%j semanas → es un plazo', (value) => {
    expect(isPlazoSemanas(value)).toBe(true);
  });

  it.each([0, 1, 6, 10, 20, -4, 4.5, Number.NaN])('%j → no es un plazo', (value) => {
    expect(isPlazoSemanas(value)).toBe(false);
  });
});
