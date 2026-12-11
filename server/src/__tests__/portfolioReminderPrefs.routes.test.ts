// Preferencias del recordatorio de un crédito en la Cartera (spec-50 E2): "Con acuerdo" y el beneficio de la plantilla
// de 2 días antes, por HTTP con el router REAL de la Cartera, requireAuth real, Zod, el service y el mapper reales. La
// cartera del crédito es una BD falsa de este archivo con la semántica del `updateOne` condicional de Mongo. Esperados
// literales del spec (§4 Panel, decisiones Q4/Q5 y "Preferencias"):
// - las 2 rutas son privadas (sin token → 401, sin escribir);
// - "Con acuerdo": guarda quién (del token) y cuándo; activarlo otra vez no pisa al primero; quitarlo deja null; se
//   escribe solo su subcampo (`$set` de `reminderPrefs.*`, sin `revision`);
// - el beneficio: una de las 2 opciones fijas; se escribe solo `reminderPrefs.benefit`;
// - cuerpos estrictos: otra llave, otro tipo u otro beneficio → 400 DATOS_INVALIDOS; sin cartera → 404;
// - responden el renglón con sus `reminderPrefs` (fecha en ISO). El valor por defecto sin guardar: portfolio.mapper.test.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { parseJson } from './helpers/json.js';
import { PORTFOLIO_PANEL_USER, portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { AppliedPrefsInput, FakeReminderPrefsFilter, FakeReminderPrefsUpdate, ReminderPrefsPutInput } from './helpers/portfolioTest.types.js';
import type { ReminderPrefsLean } from '../types/reminderPrefs.types.js';

const db = board.creditPaymentDb;
const NOW = new Date('2026-12-10T18:00:00.000Z');
const LATER = new Date('2026-12-10T19:00:00.000Z');
const NUMERO = '000123';
const PLAZOS = 'diferentes plazos en tu próximo crédito';
const MONTO_ALTO = 'un monto más alto para tu próximo crédito';
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const NOT_FOUND = { message: 'Este crédito no tiene fecha de pago cargada. Súbela en el CSV de créditos.', code: 'CARTERA_NO_ENCONTRADA' };
const ROW = {
  _id: new Types.ObjectId(), numeroCredito: NUMERO, revision: 0, scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
  updatedAt: NOW, creditName: 'Ana Ruiz', waId: '525512345678', lastReminder: null, streak: null
};
/** Las preferencias guardadas del crédito; `null` = el crédito no tiene cartera. `undefined` dentro = documento viejo. */
let stored: { reminderPrefs?: ReminderPrefsLean } | null = null;

/** Las preferencias guardadas con lo que escribe el `$set` punteado (solo las rutas que trae). */
function appliedPrefs(input: AppliedPrefsInput): ReminderPrefsLean {
  const set = input.update.$set;
  const withAgreement = 'reminderPrefs.withAgreement' in set ? (set['reminderPrefs.withAgreement'] ?? null) : (input.current.withAgreement ?? null);
  const benefit = set['reminderPrefs.benefit'] === MONTO_ALTO || set['reminderPrefs.benefit'] === PLAZOS ? set['reminderPrefs.benefit'] : input.current.benefit;
  return { withAgreement, benefit };
}

/** `CreditPayment.updateOne` con la semántica de Mongo: el filtro condicional de "Con acuerdo" y el `$set` punteado. */
function prefsUpdateOne(filter: FakeReminderPrefsFilter, update: FakeReminderPrefsUpdate) {
  const current = stored?.reminderPrefs ?? { withAgreement: null, benefit: PLAZOS };
  const alreadyOn = 'reminderPrefs.withAgreement' in filter && (current.withAgreement ?? null) !== null;
  if (!stored || filter.numeroCredito !== NUMERO || alreadyOn) return Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
  stored = { reminderPrefs: appliedPrefs({ current, update }) };
  return Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
}

/** PUT a una de las 2 rutas; el status y el body. */
async function put(input: ReminderPrefsPutInput) {
  const auth = input.authorization === null ? { authorization: null } : {};
  const result = await portfolioRequest({ method: 'PUT', path: `/portfolio/${NUMERO}/${input.route}`, json: input.json, ...auth });
  // Sin token, Express responde el texto "Unauthorized" (no JSON).
  return { status: result.status, body: result.status === 401 ? {} : parseJson(result.text) };
}

beforeEach(() => {
  board.resetCreditPaymentDb();
  stored = {};
  db.updateOne.mockImplementation(prefsUpdateOne);
  db.exists.mockImplementation(() => Promise.resolve(stored ? { _id: ROW._id } : null));
  db.aggregate.mockImplementation(() => Promise.resolve(stored ? [{ ...ROW, ...stored }] : []));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('las rutas son privadas', () => {
  it.each(['agreement', 'reminder-benefit'] as const)('PUT %s sin token → 401 sin escribir', async (route) => {
    const result = await put({ route, json: route === 'agreement' ? { on: true } : { benefit: MONTO_ALTO }, authorization: null });
    expect(result.status).toBe(401);
    expect(db.updateOne).not.toHaveBeenCalled();
  });
});

describe('PUT /api/portfolio/:n/agreement · "Con acuerdo"', () => {
  it('activar → 200 con el renglón: quién (del token) y cuándo (ISO); se escribe solo el subcampo, condicionado a que no esté activo', async () => {
    const result = await put({ route: 'agreement', json: { on: true } });
    expect([result.status, result.body.reminderPrefs]).toStrictEqual([200, { withAgreement: { by: PORTFOLIO_PANEL_USER, at: NOW.toISOString() }, benefit: PLAZOS }]);
    expect(db.updateOne.mock.calls).toStrictEqual([[
      { numeroCredito: NUMERO, 'reminderPrefs.withAgreement': null },
      { $set: { 'reminderPrefs.withAgreement': { by: PORTFOLIO_PANEL_USER, at: NOW } } }
    ]]);
  });

  it('activarlo otra vez (doble clic, una hora después) → 200 y se queda quién y cuándo del primero', async () => {
    await put({ route: 'agreement', json: { on: true } });
    vi.setSystemTime(LATER);
    const result = await put({ route: 'agreement', json: { on: true } });
    expect([result.status, result.body.reminderPrefs]).toStrictEqual([200, { withAgreement: { by: PORTFOLIO_PANEL_USER, at: NOW.toISOString() }, benefit: PLAZOS }]);
  });

  it('quitarlo → 200 y queda null (se quita a mano)', async () => {
    await put({ route: 'agreement', json: { on: true } });
    const result = await put({ route: 'agreement', json: { on: false } });
    expect([result.status, result.body.reminderPrefs]).toStrictEqual([200, { withAgreement: null, benefit: PLAZOS }]);
  });

  it('ninguna escritura toca `revision` ni otro campo del pago', async () => {
    await put({ route: 'agreement', json: { on: true } });
    await put({ route: 'agreement', json: { on: false } });
    await put({ route: 'reminder-benefit', json: { benefit: MONTO_ALTO } });
    const keys = db.updateOne.mock.calls.flatMap(([, update]) => [...Object.keys(update), ...Object.keys(update.$set)]);
    expect([...new Set(keys)].sort()).toStrictEqual(['$set', 'reminderPrefs.benefit', 'reminderPrefs.withAgreement']);
  });

  it.each([
    { label: 'texto en lugar de booleano', json: { on: 'true' } },
    { label: 'sin on', json: {} },
    { label: 'una llave de más (el actor no viene del body)', json: { on: true, by: 'otro' } }
  ])('$label → 400 DATOS_INVALIDOS sin escribir', async ({ json }) => {
    expect(await put({ route: 'agreement', json })).toStrictEqual({ status: 400, body: INVALID_DATA });
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it('sin cartera → 404 CARTERA_NO_ENCONTRADA', async () => {
    stored = null;
    expect(await put({ route: 'agreement', json: { on: true } })).toStrictEqual({ status: 404, body: NOT_FOUND });
  });
});

describe('PUT /api/portfolio/:n/reminder-benefit · el beneficio de la plantilla de 2 días antes', () => {
  it('"un monto más alto…" → 200, se escribe solo `reminderPrefs.benefit` y el renglón lo trae', async () => {
    const result = await put({ route: 'reminder-benefit', json: { benefit: MONTO_ALTO } });
    expect([result.status, result.body.reminderPrefs]).toStrictEqual([200, { withAgreement: null, benefit: MONTO_ALTO }]);
    expect(db.updateOne.mock.calls).toStrictEqual([[{ numeroCredito: NUMERO }, { $set: { 'reminderPrefs.benefit': MONTO_ALTO } }]]);
  });

  it.each([
    { label: 'otro texto', json: { benefit: 'un límite más alto' } },
    { label: 'sin beneficio', json: {} },
    { label: 'una llave de más', json: { benefit: MONTO_ALTO, on: true } }
  ])('$label → 400 DATOS_INVALIDOS sin escribir', async ({ json }) => {
    expect(await put({ route: 'reminder-benefit', json })).toStrictEqual({ status: 400, body: INVALID_DATA });
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it('sin cartera → 404 CARTERA_NO_ENCONTRADA', async () => {
    stored = null;
    expect(await put({ route: 'reminder-benefit', json: { benefit: MONTO_ALTO } })).toStrictEqual({ status: 404, body: NOT_FOUND });
  });
});
