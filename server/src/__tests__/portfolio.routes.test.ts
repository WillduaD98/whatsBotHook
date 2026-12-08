// Rutas de la pantalla Cartera (spec-18 B1): GET /api/portfolio, POST …/physical-payment, PATCH …/amount y POST
// …/reminder. Frontera falsa: setup/clientes.setup.ts (Credit, Message, WhatsApp) y CreditPayment
// (helpers/creditPaymentMocks.ts); router, requireAuth, Zod, controller, services, mappers y errorHandler corren reales.
// Esperados desde spec-18:
// - "Diseño técnico" e "Inventario B1": rutas con `requireAuth`, Zod y whitelist; el actor sale del token, nunca del
//   cuerpo; operaciones condicionadas al `dueDay` visto (409 si cambió); la plantilla la elige el servidor.
// - Regla 3: estados contra hoy en México (vence hoy / atrasado con sus días / al corriente); los inactivos no salen.
// - Panel: pestañas Vence hoy, Atrasados (más días arriba) y Al corriente. Regla 5: "Actualizar monto" guarda quién,
//   cuándo, de y a, y quita el aviso por hoy.
// - "Plantilla sugerida": hoy → recordatorio_hoy_es_tu_pago; 1 día → pago_atrasado; 2 → regulariza_tu_pago; 3+ →
//   pago_atrasado_cobranza; mandada con `sendPaymentReminder`.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m } from './helpers/clienteModuleMocks.js';
import { PORTFOLIO_PANEL_USER, portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { CreditPaymentFixture, PaymentAtInput, PortfolioRowFixture } from './helpers/portfolioTest.types.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-08T18:00:00.000Z');
const NUMERO = '000123';
const WAID = '525512345678';
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const NOT_FOUND = { message: 'Este crédito no tiene fecha de pago cargada. Súbela en el CSV de créditos.', code: 'CARTERA_NO_ENCONTRADA' };
const CHANGED = { message: 'Alguien más ya cambió este pago. Recarga la cartera.', code: 'PAGO_YA_CAMBIO' };
const NO_PHONE = { message: 'Este crédito no tiene teléfono en el CSV; no se puede mandar el recordatorio.', code: 'SIN_TELEFONO' };
const CREDIT = { numeroCredito: NUMERO, nombre: 'Ana Ruiz', clabe: '012345678901234567', referencia: 'REF-0042', activo: true, waId: WAID };
const PAYMENT_ID = new Types.ObjectId();

/** El pago de cartera del crédito con ese día que toca (sin nada aplicado). */
function paymentAt(input: PaymentAtInput): CreditPaymentFixture {
  return {
    _id: PAYMENT_ID, numeroCredito: NUMERO, revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 750,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    updatedAt: NOW, ...input.overrides
  };
}

/** El renglón leído del aggregate: el pago más el nombre y el teléfono del crédito activo. */
function rowAt(input: PaymentAtInput): PortfolioRowFixture {
  return { ...paymentAt(input), creditName: 'Ana Ruiz', waId: WAID };
}

beforeEach(() => {
  resetCreditPaymentDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('las 4 rutas son privadas (requireAuth, §23)', () => {
  it.each([
    ['GET', '/portfolio?tab=late'],
    ['POST', `/portfolio/${NUMERO}/physical-payment`],
    ['PATCH', `/portfolio/${NUMERO}/amount`],
    ['POST', `/portfolio/${NUMERO}/reminder`]
  ] as const)('%s %s sin token → 401 sin tocar la BD', async (method, path) => {
    expect((await portfolioRequest({ method, path, json: method === 'GET' ? undefined : {}, authorization: null })).status).toBe(401);
    expect([db.aggregate.mock.calls.length, db.findOne.mock.calls.length]).toStrictEqual([0, 0]);
  });
});

describe('GET /api/portfolio · la pestaña', () => {
  it('atrasados, buscando y en la página 2 → una consulta: pestaña, búsqueda literal, más días arriba, salto y tope', async () => {
    db.aggregate.mockResolvedValue([{ items: [], total: [], tabCounts: [], latePending: [] }]);
    await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late&q=A.n*&page=2&pageSize=10' });
    const [[pipeline]] = db.aggregate.mock.calls;
    expect(pipeline?.slice(0, 3)).toStrictEqual([
      { $lookup: { from: 'credits', localField: 'numeroCredito', foreignField: 'numeroCredito', as: 'credit' } },
      { $unwind: '$credit' },
      { $match: { 'credit.activo': true } }
    ]);
    const inTab = { $match: { tab: 'late', $or: [{ creditName: { $regex: 'A\\.n\\*', $options: 'i' } }, { numeroCredito: { $regex: 'A\\.n\\*' } }] } };
    expect(pipeline?.at(-1)).toMatchObject({
      // spec-21 "B corregida": ordena por largo y luego por texto (= numérico), y el largo no sale.
      $facet: {
        items: [
          inTab,
          { $addFields: { numeroCreditoLength: { $strLenCP: '$numeroCredito' } } },
          { $sort: { dueDay: 1, numeroCreditoLength: 1, numeroCredito: 1 } },
          { $skip: 10 },
          { $limit: 10 },
          { $project: { numeroCreditoLength: 0 } }
        ],
        total: [inTab, { $count: 'count' }]
      }
    });
  });

  it('la respuesta: renglones con su estado, los conteos de las 3 pestañas (0 si no hay) y lo pendiente de los atrasados', async () => {
    db.aggregate.mockResolvedValue([{
      items: [rowAt({ dueDay: '2026-12-07' })], total: [{ count: 1 }], tabCounts: [{ _id: 'late', count: 1 }], latePending: [{ total: 750 }]
    }]);
    const body = JSON.parse((await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late' })).text);
    expect(body).toMatchObject({ tab: 'late', total: 1, page: 1, pageSize: 20, tabCounts: { today: 0, late: 1, current: 0 }, latePending: 750 });
    expect(body.items[0]).toMatchObject({
      numeroCredito: NUMERO, creditName: 'Ana Ruiz', tab: 'late', lateDays: 1, needsAmountUpdate: true,
      reminder: { kind: 'atraso', template: 'pago_atrasado' }
    });
  });

  it.each(['/portfolio', '/portfolio?tab=otra', `/portfolio?tab=late&q=${'a'.repeat(101)}`])('%s → 400 sin consultar', async (path) => {
    const result = await portfolioRequest({ method: 'GET', path });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, INVALID_DATA]);
    expect(db.aggregate).not.toHaveBeenCalled();
  });
});

describe('POST /api/portfolio/:numeroCredito/physical-payment · "Pago físico"', () => {
  it('abono parcial → se aplica con el usuario del token (no el del cuerpo), condicionado a la revisión; 200 con el renglón', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    db.updatedLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07', overrides: { revision: 1 } }));
    const applied = { kind: 'PHYSICAL' as const, proofId: null, amount: 300, paidOn: '2026-12-08', onTime: false, by: PORTFOLIO_PANEL_USER, at: NOW };
    db.aggregate.mockResolvedValue([rowAt({ dueDay: '2026-12-07', overrides: { appliedTotal: 300, applications: [applied] } })]);
    const json = { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 300, username: 'otro', numeroCredito: '999' };
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/CR-${NUMERO}/physical-payment`, json });
    expect(result.status).toBe(200);
    expect(db.findOne).toHaveBeenCalledWith({ numeroCredito: NUMERO });
    const [[filter, update]] = db.findOneAndUpdate.mock.calls;
    expect(filter).toStrictEqual({ _id: PAYMENT_ID, revision: 0 });
    expect(update).toMatchObject({
      $set: { appliedTotal: 300, applications: [{ kind: 'PHYSICAL', proofId: null, amount: 300, paidOn: '2026-12-08', onTime: false, by: PORTFOLIO_PANEL_USER, at: NOW }] },
      $inc: { revision: 1 }
    });
    expect(JSON.parse(result.text)).toMatchObject({ numeroCredito: NUMERO, appliedTotal: 300, pending: 450, physicalTotal: 300 });
  });

  it.each([
    { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 0 },
    { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: -5 },
    { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 1_000_001 },
    { dueDay: '07/12/2026', paidOn: '2026-12-08', amount: 300 },
    { dueDay: '2026-12-07', amount: 300 },
    { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: '300' }
  ])('cuerpo %j → 400 sin tocar la cartera', async (json) => {
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/physical-payment`, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, INVALID_DATA]);
    expect(db.findOne).not.toHaveBeenCalled();
  });

  // spec-21: fuera del rango 4–10 (3 y 11, literales) o sin dígitos → 400.
  it.each(['abc', '123', '12345678901'])('número %j en la ruta (fuera de 4–10 dígitos) → 400 sin tocar la cartera', async (numero) => {
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${numero}/physical-payment`, json: { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 1 } });
    expect(result.status).toBe(400);
    expect(db.findOne).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/portfolio/:numeroCredito/amount · "Actualizar monto"', () => {
  it('el monto nuevo con quién (del token), cuándo, de y a; quita el aviso por hoy', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    db.updatedLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07', overrides: { revision: 1 } }));
    db.aggregate.mockResolvedValue([rowAt({ dueDay: '2026-12-07', overrides: { currentAmount: 900, amountUpdatedDay: '2026-12-08' } })]);
    const result = await portfolioRequest({ method: 'PATCH', path: `/portfolio/${NUMERO}/amount`, json: { dueDay: '2026-12-07', amount: 900, username: 'otro' } });
    expect(result.status).toBe(200);
    const [[, update]] = db.findOneAndUpdate.mock.calls;
    expect(update).toMatchObject({
      $set: { currentAmount: 900, amountUpdatedDay: '2026-12-08', amountChanges: [{ by: PORTFOLIO_PANEL_USER, at: NOW, from: 750, to: 900 }] }
    });
    expect(JSON.parse(result.text)).toMatchObject({ amountDue: 900, needsAmountUpdate: false });
  });
});

describe('acciones · el pago cambió o no hay cartera', () => {
  const ACTIONS = [
    ['POST', `/portfolio/${NUMERO}/physical-payment`, { dueDay: '2026-12-01', paidOn: '2026-12-08', amount: 100 }],
    ['PATCH', `/portfolio/${NUMERO}/amount`, { dueDay: '2026-12-01', amount: 900 }]
  ] as const;

  it.each(ACTIONS)('%s %s con un dueDay que ya no es el que toca → 409 sin escribir', async (method, path, json) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    const result = await portfolioRequest({ method, path, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, CHANGED]);
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each(ACTIONS)('%s %s sin cartera → 404', async (method, path, json) => {
    const result = await portfolioRequest({ method, path, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([404, NOT_FOUND]);
  });

  // Fijado como está hoy (sin fuente escrita): la escritura se guarda y luego el renglón no se encuentra (crédito
  // inactivo) → 404.
  it('se guardó pero el crédito ya no está activo (el renglón no sale) → 404', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    db.updatedLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    const result = await portfolioRequest({ method: 'PATCH', path: `/portfolio/${NUMERO}/amount`, json: { dueDay: '2026-12-07', amount: 900 } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([404, NOT_FOUND]);
    expect(db.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/portfolio/:numeroCredito/reminder · la plantilla la elige el servidor', () => {
  const VARS = { clabe: CREDIT.clabe, referencia: CREDIT.referencia };

  it.each([
    ['vence hoy', '2026-12-08', () => m.sendTemplateRecordatorioPagoHoy, { monto: '750', ...VARS }],
    ['1 día', '2026-12-07', () => m.sendTemplatePagoAtrasado, VARS],
    ['2 días', '2026-12-06', () => m.sendTemplateRegularizaTuPago, { nombre: 'Ana Ruiz', ...VARS }],
    ['3 días', '2026-12-05', () => m.sendTemplatePagoAtrasadoCobranza, { nombre: 'Ana Ruiz', ...VARS }],
    ['10 días', '2026-11-28', () => m.sendTemplatePagoAtrasadoCobranza, { nombre: 'Ana Ruiz', ...VARS }]
  ])('%s → 204 y esa plantilla a su teléfono del CSV', async (_label, dueDay, template, variables) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay } });
    expect(result.status).toBe(204);
    expect(m.creditFindOne).toHaveBeenCalledWith({ numeroCredito: NUMERO, activo: true });
    expect(template()).toHaveBeenCalledWith(WAID, variables);
  });

  // spec-18 "Bordes de Tests" (3): al corriente → la plantilla `antes` (recordatorio_de_pago1), ya no 400.
  it('al corriente (fecha después de hoy) → 204 con recordatorio_de_pago1: nombre, fecha, monto, clabe y referencia', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-09' }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay: '2026-12-09' } });
    expect(result.status).toBe(204);
    expect(m.sendTemplateRecordatorioPago).toHaveBeenCalledWith(WAID, { nombre: 'Ana Ruiz', fecha: 'miércoles 9 de diciembre', monto: '750', ...VARS });
  });

  it.each([
    ['sin teléfono en el CSV', { ...CREDIT, waId: null }, '2026-12-07', { status: 409, error: NO_PHONE }],
    ['crédito inactivo o sin cartera', null, '2026-12-07', { status: 404, error: NOT_FOUND }],
    ['el pago ya cambió', CREDIT, '2026-12-01', { status: 409, error: CHANGED }]
  ])('%s → su error, sin mandar', async (_label, credit, dueDay, { status, error }) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    m.creditFindOne.mockResolvedValue(credit);
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([status, error]);
    expect(m.sendTemplatePagoAtrasado).not.toHaveBeenCalled();
  });
});
