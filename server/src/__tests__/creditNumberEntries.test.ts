// Caracterización de las entradas del número de crédito (spec-56 E1a R3, "Opción A"): el modelo deja de normalizar
// (se quita el setter de Credit y ClienteCredito) y la forma canónica la da cada entrada con `normalizeCreditNumber`.
// Regla: "12-34" y " 1234 " siguen encontrando el crédito "1234" en el bot (findCreditByNumber y findCreditForPhone),
// el CSV (carga del catálogo y del piloto, con su teléfono corregido a mano), la ruta del panel (toPortfolioCreditNumber)
// y el alcance de comprobantes. Frontera falsa: Credit y ClienteCredito, que comparan exacto como Mongo (sin setter), así
// que lo que llega a la BD ya tiene que venir en solo dígitos. Pasa con el setter y debe seguir pasando sin él. La vista
// previa se fija en credits.preview.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditNumberRowInput, FakeCreditLookupFilter, FakeEditedPhonesFilter, StoredCreditNumber } from './helpers/creditNumberEntriesTest.types.js';

const db = vi.hoisted(() => {
  const credits: StoredCreditNumber[] = [];
  return { credits, creditBulkWrite: vi.fn(), profileBulkWrite: vi.fn() };
});
vi.mock('../models/Credit.js', () => ({
  Credit: {
    findOne: (filter: FakeCreditLookupFilter) => ({
      lean: () => Promise.resolve(db.credits.find((credit) => credit.numeroCredito === filter.numeroCredito && credit.activo === filter.activo && (filter.waId === undefined || filter.waId.$in.includes(credit.waId))) ?? null)
    }),
    find: (filter: FakeEditedPhonesFilter) => ({
      lean: () => Promise.resolve(db.credits.filter((credit) => filter.numeroCredito.$in.includes(credit.numeroCredito) && credit.phoneEditedAt !== null))
    }),
    bulkWrite: db.creditBulkWrite
  }
}));
vi.mock('../models/ClienteCredito.js', () => ({ ClienteCredito: { bulkWrite: db.profileBulkWrite } }));

import { toPaymentProofListInput } from '../mappers/paymentProof.mapper.js';
import { toPortfolioCreditNumber } from '../mappers/portfolio.mapper.js';
import { findCreditByNumber, findCreditForPhone } from '../services/credit.service.js';
import { loadCreditsCsv } from '../services/creditsCsvLoad.service.js';

/** Cómo llega escrito el número 1234 en cada entrada. */
const WRITTEN_FORMS = ['12-34', ' 1234 '];

/** El crédito 1234 guardado (forma canónica), del WhatsApp 52 55 1234 5678, con el teléfono corregido a mano. */
const STORED: StoredCreditNumber = { numeroCredito: '1234', activo: true, waId: '525512345678', phoneEditedAt: new Date('2026-12-01T12:00:00Z') };

/** Una fila del CSV con el catálogo y el piloto completos, con el número escrito así y otro teléfono. */
function csvRow(input: CreditNumberRowInput) {
  return { numeroCredito: input.numeroCredito, nombre: 'Ana Ruiz', clabe: '012180001234567890', referencia: 'REF-1', waId: '525599990000', limite: '10000', plazos: '4|8' };
}

beforeEach(() => {
  db.credits.length = 0;
  db.credits.push({ ...STORED });
  db.creditBulkWrite.mockReset().mockResolvedValue({ upsertedCount: 0, modifiedCount: 1 });
  db.profileBulkWrite.mockReset().mockResolvedValue({ upsertedCount: 0, modifiedCount: 1 });
});

describe('el bot: el número que escribe el cliente', () => {
  it.each(WRITTEN_FORMS)('findCreditByNumber(%j) → el crédito 1234', async (numeroCredito) => {
    expect((await findCreditByNumber({ numeroCredito }))?.numeroCredito).toBe('1234');
  });

  it.each(WRITTEN_FORMS)('findCreditForPhone(%j) desde su WhatsApp (con el 1 de 521) → el crédito 1234', async (numeroCredito) => {
    expect((await findCreditForPhone({ numeroCredito, waId: '5215512345678' }))?.numeroCredito).toBe('1234');
  });

  it('un número que no está guardado → null (la BD falsa no encuentra cualquier cosa)', async () => {
    expect([await findCreditByNumber({ numeroCredito: '12-35' }), await findCreditForPhone({ numeroCredito: '9999', waId: '525512345678' })]).toStrictEqual([null, null]);
  });
});

describe('el CSV: la carga del catálogo y del piloto, con el teléfono corregido a mano', () => {
  it.each(WRITTEN_FORMS)('%j → los dos escriben el crédito 1234 con el teléfono corregido, no el de la fila', async (numeroCredito) => {
    await loadCreditsCsv({ rows: [csvRow({ numeroCredito })] });
    const [[creditOperations]] = db.creditBulkWrite.mock.calls;
    const [[profileOperations]] = db.profileBulkWrite.mock.calls;
    expect(creditOperations[0].updateOne).toMatchObject({ filter: { numeroCredito: '1234' }, update: { $set: { numeroCredito: '1234', waId: '525512345678' } } });
    expect(profileOperations[0].updateOne).toMatchObject({ filter: { waId: '525512345678' }, update: { $set: { numeroCredito: '1234' } } });
  });
});

describe('el panel: el número de la ruta (Cartera: recordatorio, teléfono, pagos)', () => {
  it.each(WRITTEN_FORMS)('toPortfolioCreditNumber(%j) → 1234', (numeroCredito) => {
    expect(toPortfolioCreditNumber({ params: { numeroCredito } })).toBe('1234');
  });
});

describe('comprobantes: el alcance de la lista', () => {
  it.each(WRITTEN_FORMS)('numeroCredito=%j → los comprobantes del crédito 1234', (numeroCredito) => {
    const request = toPaymentProofListInput({ query: { numeroCredito } });
    expect(request.ok && request.input.scope).toStrictEqual({ kind: 'credit', numeroCredito: '1234' });
  });
});
