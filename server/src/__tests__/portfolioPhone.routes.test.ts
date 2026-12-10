// "Corregir teléfono" desde la Cartera (spec-41 Parte A): PATCH /api/portfolio/:numeroCredito/phone por HTTP con el
// router real. Frontera falsa: setup/clientes.setup.ts (Credit, ClienteCredito, CreditPhoneChange) y CreditPayment
// (helpers/creditPaymentMocks.ts); requireAuth, Zod, controller, service y mappers corren reales. Esperados desde el
// spec (Parte A, "Decisiones con el inventario de Tests" 3, decisiones de WD 1A, "Huecos H1 y H2" y textos aprobados):
// - sin token → 401; teléfono que no da 52 + 10 dígitos → 400 TELEFONO_INVALIDO; cuerpo con otra forma → 400;
// - sin crédito activo → 404 CREDITO_NO_ENCONTRADO; el mismo número (también como 521) → 200 sin escribir ni registro;
// - otro crédito activo de otra persona → 409 TELEFONO_EN_USO; de la misma persona (renovación) → 200;
// - un perfil del piloto de otro crédito en el número: otra persona, crédito inactivo o inexistente → 409; misma persona
//   → 200, solo cambia el crédito (profileMoved false);
// - sin nadie: el crédito con su teléfono y phoneEditedAt, su perfil movido y CreditPhoneChange { from, to,
//   profileMoved, actor del token, at }.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m } from './helpers/clienteModuleMocks.js';
import type { FakeFilter } from './helpers/clienteModule.types.js';
import { PORTFOLIO_PANEL_USER, portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { GivenPhoneOwnersInput } from './helpers/portfolioTest.types.js';

const NOW = new Date('2026-12-10T18:00:00.000Z');
const NUMERO = '000123';
const PATH = `/portfolio/${NUMERO}/phone`;
const OLD_WAID = '525500000000';
const NEW_WAID = '525512345678';
const CREDIT = { _id: new Types.ObjectId(), numeroCredito: NUMERO, nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1', activo: true, waId: OLD_WAID };
const IN_USE = { message: 'Ese teléfono ya está ligado a otro crédito activo.', code: 'TELEFONO_EN_USO' };
const ROW = {
  _id: new Types.ObjectId(), numeroCredito: NUMERO, revision: 0, scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
  updatedAt: NOW, creditName: 'Ana Ruiz', waId: NEW_WAID, lastReminder: null
};

/** Quién más tiene el número: otros créditos activos (sus nombres) y el perfil del piloto de otro crédito (y ese crédito). */
function givenPhoneOwners(input: GivenPhoneOwnersInput): void {
  m.creditPhonesLean.mockResolvedValue(input.otherCreditNames.map((nombre, index) => ({ numeroCredito: `00090${index}`, nombre })));
  m.clienteCreditoFindOne.mockImplementation((filter: FakeFilter) => Promise.resolve('waId' in filter && input.profileCredit !== undefined ? { numeroCredito: '000777' } : null));
  m.creditFindOne.mockImplementation((filter: FakeFilter) => {
    if (filter.numeroCredito === NUMERO) return Promise.resolve(CREDIT);
    return Promise.resolve(filter.numeroCredito === '000777' ? (input.profileCredit ?? null) : null);
  });
}

/** Ninguna escritura del cambio de teléfono. */
function expectNothingWritten(): void {
  expect([m.creditUpdateOne.mock.calls, m.clienteCreditoUpdateOne.mock.calls, m.creditPhoneChangeCreate.mock.calls]).toStrictEqual([[], [], []]);
}

beforeEach(() => {
  board.resetCreditPaymentDb();
  board.creditPaymentDb.aggregate.mockResolvedValue([ROW]);
  givenPhoneOwners({ otherCreditNames: [] });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PATCH /api/portfolio/:numeroCredito/phone · entradas', () => {
  it('sin token → 401 sin escribir', async () => {
    expect((await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID }, authorization: null })).status).toBe(401);
    expectNothingWritten();
  });

  it.each([
    { label: '10 dígitos sin 52', json: { waId: '5512345678' }, error: { message: 'Escribe el teléfono con 52 + 10 dígitos.', code: 'TELEFONO_INVALIDO' } },
    { label: 'cuerpo vacío', json: {}, error: { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' } },
    { label: 'otro campo', json: { waId: NEW_WAID, nombre: 'otro' }, error: { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' } }
  ])('$label → 400 sin escribir', async ({ json, error }) => {
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, error]);
    expectNothingWritten();
  });

  it('sin crédito activo → 404 CREDITO_NO_ENCONTRADO con su texto', async () => {
    m.creditFindOne.mockResolvedValue(null);
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([404, { message: 'Este crédito ya no está activo. Recarga la cartera.', code: 'CREDITO_NO_ENCONTRADO' }]);
    expectNothingWritten();
  });

  it('el mismo número que ya tiene (escrito como 521) → 200 sin escribir ni dejar registro', async () => {
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: '5215500000000' } });
    expect(result.status).toBe(200);
    expectNothingWritten();
  });
});

describe('PATCH /api/portfolio/:numeroCredito/phone · ¿de quién es el número?', () => {
  it('nadie más lo tiene → el crédito con su teléfono y phoneEditedAt, su perfil movido y el registro; 200 con el renglón', async () => {
    m.clienteCreditoUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: '521 55 1234 5678' } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text)).toMatchObject({ numeroCredito: NUMERO, waId: NEW_WAID });
    expect(m.creditUpdateOne.mock.calls).toStrictEqual([[{ _id: CREDIT._id }, { $set: { waId: NEW_WAID, phoneEditedAt: NOW } }]]);
    expect(m.clienteCreditoUpdateOne.mock.calls).toStrictEqual([[{ numeroCredito: NUMERO }, { $set: { waId: NEW_WAID } }]]);
    expect(m.creditPhoneChangeCreate.mock.calls).toStrictEqual([[{
      numeroCredito: NUMERO, from: OLD_WAID, to: NEW_WAID, profileMoved: true, actor: { kind: 'PANEL', username: PORTFOLIO_PANEL_USER }, at: NOW
    }]]);
  });

  it('busca a los demás en las dos formas del número (52 y 521) y sin contar al propio crédito', async () => {
    await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID } });
    expect(m.creditFind).toHaveBeenCalledWith({ waId: { $in: [NEW_WAID, '5215512345678'] }, activo: true, numeroCredito: { $ne: NUMERO } });
  });

  it.each([
    { label: 'otro crédito activo de otra persona', owners: { otherCreditNames: ['Luis Pérez'] } },
    { label: 'perfil del piloto de otra persona', owners: { otherCreditNames: [], profileCredit: { numeroCredito: '000777', nombre: 'Luis Pérez' } } },
    { label: 'perfil del piloto de un crédito inactivo o que ya no existe', owners: { otherCreditNames: [], profileCredit: null } }
  ])('$label → 409 TELEFONO_EN_USO con su texto, sin escribir', async ({ owners }) => {
    givenPhoneOwners(owners);
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, IN_USE]);
    expectNothingWritten();
  });

  it('otro crédito activo de la misma persona (renovación, sin acentos ni mayúsculas) → 200 y se cambia', async () => {
    givenPhoneOwners({ otherCreditNames: ['ANA  RUIZ'] });
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID } });
    expect([result.status, m.creditUpdateOne.mock.calls.length]).toStrictEqual([200, 1]);
  });

  it('perfil del piloto de la misma persona → 200; cambia el crédito, su perfil NO se mueve; profileMoved false', async () => {
    givenPhoneOwners({ otherCreditNames: [], profileCredit: { numeroCredito: '000777', nombre: 'Ana Ruiz' } });
    const result = await portfolioRequest({ method: 'PATCH', path: PATH, json: { waId: NEW_WAID } });
    expect(result.status).toBe(200);
    expect([m.creditUpdateOne.mock.calls.length, m.clienteCreditoUpdateOne.mock.calls]).toStrictEqual([1, []]);
    expect(m.creditPhoneChangeCreate.mock.calls[0]?.[0]).toMatchObject({ profileMoved: false });
  });
});
