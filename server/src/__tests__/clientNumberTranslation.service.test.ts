// La lectura de la traducción del número de cliente y la verificación del bot (spec-56 E1c,
// services/clientNumberTranslation.service.ts), sobre la BD falsa de helpers/creditNumberMigrationStore.ts (proyecto
// "numeroCliente"). Esperados del spec (borde 8, "Inventario de E1c y decisiones", "Bordes de E1c" 2):
// - el bot primero busca lo tecleado como número de crédito de su mismo teléfono; si no, como su número de cliente →
//   su único crédito activo sin liquidar (sin cartera cuenta como sin liquidar);
// - ambiguo, liquidado, inactivo, de otro teléfono o desconocido → null (el bot lo cuenta como intento fallido);
// - sin números que traducir, no se lee nada.
import { describe, expect, it } from 'vitest';
import type { CreditForPhoneInput } from '../types/credit.types.js';
import { findCreditForPhoneOrClient, findUnsettledCreditForPhone, readClientNumberTranslations } from '../services/clientNumberTranslation.service.js';
import { fakeCreditModule, fakeCreditPaymentModule, givenDocs } from './helpers/creditNumberMigrationStore.js';

const ANA = '525512345678';

/** Lo que encuentra el bot con lo tecleado desde ese teléfono: su número de crédito, o null. */
async function botFinds(input: CreditForPhoneInput) {
  return (await findCreditForPhoneOrClient(input))?.numeroCredito ?? null;
}

describe('findCreditForPhoneOrClient · la verificación del bot', () => {
  it.each([
    { label: 'su número de crédito', typed: '7777', expected: '7777' },
    { label: 'su número de cliente "12-34" → su crédito sin liquidar', typed: '12-34', expected: '7777' },
    { label: 'un número que no es de nadie', typed: '5555', expected: null }
  ])('$label → $expected', async ({ typed, expected }) => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '7777', numeroCliente: '1234', waId: ANA, activo: true }] });
    expect(await botFinds({ numeroCredito: typed, waId: '5215512345678' })).toBe(expected);
  });

  it('si lo tecleado es número de crédito de su teléfono, gana aunque también sea un número de cliente', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234', waId: ANA, activo: true }, { numeroCredito: '7777', numeroCliente: '1234', waId: ANA, activo: true }] });
    expect(await botFinds({ numeroCredito: '1234', waId: ANA })).toBe('1234');
  });

  it.each([
    { label: 'dos créditos sin liquidar (ambiguo)', credits: [{ numeroCredito: '7777' }, { numeroCredito: '8888' }], payments: [] },
    { label: 'su único crédito está liquidado', credits: [{ numeroCredito: '7777' }], payments: [{ numeroCredito: '7777', settledAt: new Date('2026-12-10T12:00:00Z') }] },
    { label: 'su crédito está inactivo', credits: [{ numeroCredito: '7777', activo: false }], payments: [] },
    { label: 'el crédito es de otro teléfono', credits: [{ numeroCredito: '7777', waId: '525599990000' }], payments: [] }
  ])('$label → null', async ({ credits, payments }) => {
    givenDocs({ model: 'Credit', docs: credits.map((credit) => ({ numeroCliente: '1234', waId: ANA, activo: true, ...credit })) });
    givenDocs({ model: 'CreditPayment', docs: payments });
    expect(await botFinds({ numeroCredito: '1234', waId: ANA })).toBeNull();
  });

  it('uno liquidado y otro sin liquidar (con cartera abierta) → el sin liquidar', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '7777', numeroCliente: '1234', waId: ANA, activo: true }, { numeroCredito: '8888', numeroCliente: '1234', waId: ANA, activo: true }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '7777', settledAt: new Date('2026-12-10T12:00:00Z') }, { numeroCredito: '8888', settledAt: null }] });
    expect(await botFinds({ numeroCredito: '1234', waId: ANA })).toBe('8888');
  });
});

describe('readClientNumberTranslations', () => {
  it('sin números (vacíos o sin dígitos) → mapa vacío, sin leer la BD', async () => {
    const translations = await readClientNumberTranslations({ typed: [{ waId: ANA, number: '' }, { waId: ANA, number: 'abc' }] });
    expect([translations.size, fakeCreditModule.Credit.find.mock.calls.length, fakeCreditPaymentModule.CreditPayment.find.mock.calls.length]).toStrictEqual([0, 0, 0]);
  });
});

// spec-56 E2: todos los créditos de su WhatsApp (52 o 521), activos o no; la cartera solo se lee si hay activos.
describe('findUnsettledCreditForPhone', () => {
  it('su crédito sin liquidar, escribiendo desde el 521 → found', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '7777', waId: ANA, activo: true }] });
    const outcome = await findUnsettledCreditForPhone({ waId: '5215512345678' });
    expect(outcome.kind === 'found' ? outcome.credit.numeroCredito : outcome.kind).toBe('7777');
  });

  it.each([
    { label: 'sin créditos → notRegistered', credits: [], kind: 'notRegistered' },
    { label: 'solo dados de baja → allSettled', credits: [{ numeroCredito: '7777', waId: ANA, activo: false }], kind: 'allSettled' }
  ])('$label, sin leer la cartera', async ({ credits, kind }) => {
    givenDocs({ model: 'Credit', docs: credits });
    expect([(await findUnsettledCreditForPhone({ waId: ANA })).kind, fakeCreditPaymentModule.CreditPayment.find.mock.calls.length]).toStrictEqual([kind, 0]);
  });

  it('su único activo está liquidado → allSettled', async () => {
    givenDocs({ model: 'Credit', docs: [{ numeroCredito: '7777', waId: ANA, activo: true }] });
    givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '7777', settledAt: new Date('2026-12-10T12:00:00Z') }] });
    expect((await findUnsettledCreditForPhone({ waId: ANA })).kind).toBe('allSettled');
  });
});
