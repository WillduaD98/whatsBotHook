// La traducción del número de cliente, pura (spec-56 E1c, mappers/clientNumberTranslation.mapper.ts). Esperados del
// spec (borde 8, "Inventario de E1c y decisiones", "Bordes de E1c"):
// - un número de cliente se traduce a su crédito activo SIN LIQUIDAR (su cartera sin settledAt; sin cartera cuenta
//   como sin liquidar), siempre del MISMO teléfono (el 521 cuenta igual que el 52);
// - si ese número ya es un número de crédito de ese teléfono, gana el número de crédito (no se traduce);
// - con más de un crédito sin liquidar, o ninguno, no se traduce (se trata como un número desconocido);
// - lo tecleado se lee en solo dígitos.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { proofTranslationsOf, toClientNumberTranslations, toPhoneCreditOutcome, translatedCreditOf, typedProofNumbers } from '../mappers/clientNumberTranslation.mapper.js';
import { creditLeanOf } from './helpers/clientNumberFixtures.js';

const ANA = '525512345678';
const ANA_7777 = creditLeanOf({ numeroCredito: '7777', numeroCliente: '1234', waId: ANA });
const ANA_8888 = creditLeanOf({ numeroCredito: '8888', numeroCliente: '1234', waId: ANA });

describe('toClientNumberTranslations · a qué crédito se traduce cada número de cliente', () => {
  it.each([
    { label: 'un crédito sin liquidar (sin cartera) → ese', candidates: [ANA_7777], settled: [], expected: '7777' },
    { label: 'uno liquidado y uno sin liquidar → el sin liquidar', candidates: [ANA_7777, ANA_8888], settled: ['7777'], expected: '8888' },
    { label: 'solo liquidados → no se traduce', candidates: [ANA_7777], settled: ['7777'], expected: null },
    { label: 'dos sin liquidar → no se traduce (ambiguo)', candidates: [ANA_7777, ANA_8888], settled: [], expected: null }
  ])('$label', ({ candidates, settled, expected }) => {
    const translations = toClientNumberTranslations({ phoneCredits: [], candidates, settledNumbers: new Set(settled) });
    expect(translatedCreditOf({ translations, waId: ANA, number: '1234' })?.numeroCredito ?? null).toBe(expected);
  });

  it('si en ese teléfono 1234 ya es un número de crédito, gana ese: no se traduce', () => {
    const translations = toClientNumberTranslations({ phoneCredits: [{ numeroCredito: '1234', waId: ANA }], candidates: [ANA_7777], settledNumbers: new Set() });
    expect(translatedCreditOf({ translations, waId: ANA, number: '1234' })).toBeNull();
  });

  it('mismo teléfono: desde el 521 y tecleado "12-34" → 7777; desde otro teléfono → no', () => {
    const translations = toClientNumberTranslations({ phoneCredits: [], candidates: [ANA_7777], settledNumbers: new Set() });
    const fromVariant = translatedCreditOf({ translations, waId: '5215512345678', number: '12-34' })?.numeroCredito;
    const fromOther = translatedCreditOf({ translations, waId: '525599990000', number: '1234' });
    expect([fromVariant, fromOther]).toStrictEqual(['7777', null]);
  });

  it('cada teléfono con sus traducciones: el mismo número de cliente en dos teléfonos no se mezcla', () => {
    const luis = creditLeanOf({ numeroCredito: '9999', numeroCliente: '1234', waId: '525599990000' });
    const translations = toClientNumberTranslations({ phoneCredits: [], candidates: [ANA_7777, luis], settledNumbers: new Set() });
    const [ofAna, ofLuis] = [ANA, '525599990000'].map((waId) => [...proofTranslationsOf({ translations, waId })]);
    expect([ofAna, ofLuis]).toStrictEqual([[['1234', '7777']], [['1234', '9999']]]);
  });
});

describe('typedProofNumbers · lo que mandaron en sus comprobantes', () => {
  it('cada número con su teléfono; los que no mandaron número no van', () => {
    const proofs = [{ _id: new Types.ObjectId(), waId: ANA, numeroCredito: '1234' }, { _id: new Types.ObjectId(), waId: '525511112222' }];
    expect(typedProofNumbers({ proofs })).toStrictEqual([{ waId: ANA, number: '1234' }]);
  });
});

// spec-56 E2 ("Bordes de E2" 2 y 6, "WD responde" caso 1): con TODOS los créditos de su WhatsApp, activos o no.
describe('toPhoneCreditOutcome · qué pasa con su WhatsApp en "Soy cliente"', () => {
  const BAJA = creditLeanOf({ numeroCredito: '6666', numeroCliente: '1234', waId: ANA, activo: false });
  it.each([
    { label: 'ningún crédito → no registrado', credits: [], settled: [], expected: { kind: 'notRegistered' } },
    { label: 'todos liquidados → allSettled', credits: [ANA_7777], settled: ['7777'], expected: { kind: 'allSettled' } },
    { label: 'solo dado de baja, sin cartera → allSettled (nunca found)', credits: [BAJA], settled: [], expected: { kind: 'allSettled' } },
    { label: 'uno sin liquidar, otro liquidado y uno de baja → found ese', credits: [ANA_7777, ANA_8888, BAJA], settled: ['7777'], expected: { kind: 'found', credit: ANA_8888 } },
    { label: 'dos sin liquidar → ambiguous', credits: [ANA_7777, ANA_8888], settled: [], expected: { kind: 'ambiguous' } }
  ])('$label', ({ credits, settled, expected }) => {
    expect(toPhoneCreditOutcome({ credits, settledNumbers: new Set(settled) })).toStrictEqual(expected);
  });
});
