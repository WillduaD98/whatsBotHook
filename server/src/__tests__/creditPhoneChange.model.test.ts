// El registro de una corrección de teléfono (spec-41 Parte A 2: "queda registro de quién y cuándo"), sin BD: se lee el
// schema de models/CreditPhoneChange.ts. Esperados: cada campo es inmutable (es un historial, §18/§21); el actor solo
// puede ser el panel (lo corrige una persona, nunca el bot); se lee por crédito, lo más reciente primero.
import { describe, expect, it } from 'vitest';
import { CreditPhoneChange } from '../models/CreditPhoneChange.js';

describe('CreditPhoneChange', () => {
  it.each(['numeroCredito', 'from', 'to', 'profileMoved', 'actor', 'at'])('%s es inmutable', (field) => {
    expect(CreditPhoneChange.schema.path(field).options.immutable).toBe(true);
  });

  it('el actor solo puede ser el panel', () => {
    expect(CreditPhoneChange.schema.path('actor.kind').options.enum).toStrictEqual(['PANEL']);
  });

  it('un solo índice: { numeroCredito: 1, at: -1 }', () => {
    expect(CreditPhoneChange.schema.indexes().map(([keys]) => keys)).toStrictEqual([{ numeroCredito: 1, at: -1 }]);
  });
});
