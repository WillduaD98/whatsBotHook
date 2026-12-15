// Rutas de la pantalla Cartera (spec-18 B1): GET /api/portfolio, POST …/physical-payment, PATCH …/amount y POST
// …/reminder. Frontera falsa: setup/clientes.setup.ts (Credit, Message, WhatsApp) y CreditPayment
// (helpers/creditPaymentMocks.ts); router, requireAuth, Zod, controller, services, mappers y errorHandler corren reales.
// Esperados desde spec-18:
// - "Diseño técnico" e "Inventario B1": rutas con `requireAuth`, Zod y whitelist; el actor sale del token, nunca del
//   cuerpo; operaciones condicionadas al `dueDay` visto (409 si cambió); la plantilla la elige el servidor.
// - Regla 3: estados contra hoy en México (vence hoy / atrasado con sus días / al corriente); los inactivos no salen.
// - Panel: pestañas Vence hoy, Atrasados (más días arriba) y Al corriente. Regla 5: "Actualizar monto" guarda quién,
//   cuándo, de y a, y quita el aviso por hoy.
// - "Plantilla sugerida": 1 día → pago_atrasado; 2 → regulariza_tu_pago; 3+ → pago_atrasado_cobranza; mandada con
//   `sendPaymentReminder`. spec-27: de −2 al día de pago va la plantilla del piloto (portfolioReminderDays.routes.test).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m, savedMessages } from './helpers/clienteModuleMocks.js';
import { metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';
import { PORTFOLIO_PANEL_USER, portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { CreditPaymentFixture, PaymentAtInput, PortfolioRowAtInput, PortfolioRowFixture } from './helpers/portfolioTest.types.js';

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

/** El renglón leído del aggregate: el pago, el nombre y el teléfono del crédito activo y su pestaña (spec-50 E4). */
function rowAt(input: PortfolioRowAtInput): PortfolioRowFixture {
  // spec-40: el aggregate deja `lastReminder` en cada renglón (null si nunca se le mandó uno desde la Cartera).
  // spec-42: y su racha del piloto (null sin un único perfil). spec-55 E3a (cambio declarado): y su nivel con el nombre y
  // la recompensa del catálogo (null sin perfil único).
  return { ...paymentAt(input), creditName: 'Ana Ruiz', clientNumber: null, waId: WAID, lastReminder: null, streak: null, tab: input.tab, level: null, levelName: null, levelReward: null };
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
    db.aggregate.mockResolvedValue([{ items: [], total: [], tabCounts: [], renewalCount: [], latePending: [] }]);
    await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late&q=A.n*&page=2&pageSize=10' });
    const [[pipeline]] = db.aggregate.mock.calls;
    expect(pipeline?.slice(0, 3)).toStrictEqual([
      { $lookup: { from: 'credits', localField: 'numeroCredito', foreignField: 'numeroCredito', as: 'credit' } },
      { $unwind: '$credit' },
      { $match: { 'credit.activo': true } }
    ]);
    // spec-56 E1c ("Bordes de E1c" 1, cambio declarado): el mismo texto busca también en el número de cliente.
    const inTab = { $match: { tab: 'late', $or: [{ creditName: { $regex: 'A\\.n\\*', $options: 'i' } }, { numeroCredito: { $regex: 'A\\.n\\*' } }, { clientNumber: { $regex: 'A\\.n\\*' } }] } };
    // spec-21 "B corregida": ordena por largo y luego por texto (= numérico), y el largo no sale. Después del tope
    // viene el último recordatorio de cada renglón (spec-40, portfolioPipeline.test.ts).
    const items = [
      inTab,
      { $addFields: { numeroCreditoLength: { $strLenCP: '$numeroCredito' } } },
      { $sort: { dueDay: 1, numeroCreditoLength: 1, numeroCredito: 1 } },
      { $skip: 10 },
      { $limit: 10 },
      { $project: { numeroCreditoLength: 0 } }
    ];
    const facet = pipeline?.at(-1);
    items.forEach((stage, index) => expect(facet).toHaveProperty(['$facet', 'items', index], stage));
    expect(facet).toMatchObject({ $facet: { total: [inTab, { $count: 'count' }] } });
  });

  it('la respuesta: renglones con su estado, los conteos de las 3 pestañas (0 si no hay) y lo pendiente de los atrasados', async () => {
    db.aggregate.mockResolvedValue([{
      items: [rowAt({ dueDay: '2026-12-07', tab: 'late' })], total: [{ count: 1 }], tabCounts: [{ _id: 'late', count: 1 }], renewalCount: [{ count: 1 }], latePending: [{ total: 750 }]
    }]);
    const body = JSON.parse((await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late' })).text);
    // spec-42: Renovaciones cuenta aparte y se cruza con las de fecha (el atrasado también cuenta ahí).
    expect(body).toMatchObject({ tab: 'late', total: 1, page: 1, pageSize: 20, tabCounts: { today: 0, late: 1, current: 0, renewals: 1 }, latePending: 750 });
    expect(body.items[0]).toMatchObject({
      numeroCredito: NUMERO, creditName: 'Ana Ruiz', tab: 'late', lateDays: 1, needsAmountUpdate: true,
      reminder: { kind: 'GENERIC', reminderKind: 'atraso', template: 'pago_atrasado' }
    });
  });

  // spec-37: "solo con comprobantes por revisar" es `withProofs=true`; otro valor → 400.
  it.each(['/portfolio', '/portfolio?tab=otra', `/portfolio?tab=late&q=${'a'.repeat(101)}`, '/portfolio?tab=late&withProofs=yes'])('%s → 400 sin consultar', async (path) => {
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
    db.aggregate.mockResolvedValue([rowAt({ dueDay: '2026-12-07', tab: 'late', overrides: { appliedTotal: 300, applications: [applied] } })]);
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
    db.aggregate.mockResolvedValue([rowAt({ dueDay: '2026-12-07', tab: 'late', overrides: { currentAmount: 900, amountUpdatedDay: '2026-12-08' } })]);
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
  // spec-34: la plantilla de cobranza sale por `sendTemplate` con su nombre y sus variables en orden.
  // spec-50 E2 (cambio declarado): los días de atraso son HÁBILES (hoy martes 8 de diciembre de 2026). Pago el sábado 5 →
  // lunes 7 y martes 8 = 2 hábiles (antes contaba 3 naturales); 3 hábiles = pago el jueves 3 (viernes 4, lunes 7, martes 8).
  it.each([
    ['1 día hábil (pago el lunes 7)', '2026-12-07', { name: 'pago_atrasado', bodyParams: ['012345678901234567', 'REF-0042'] }],
    ['2 días hábiles (pago el domingo 6)', '2026-12-06', { name: 'regulariza_tu_pago', bodyParams: ['Ana Ruiz', '012345678901234567', 'REF-0042'] }],
    ['2 días hábiles (pago el sábado 5)', '2026-12-05', { name: 'regulariza_tu_pago', bodyParams: ['Ana Ruiz', '012345678901234567', 'REF-0042'] }],
    ['3 días hábiles (pago el jueves 3)', '2026-12-03', { name: 'pago_atrasado_cobranza', bodyParams: ['Ana Ruiz', '012345678901234567', 'REF-0042'] }],
    ['7 días hábiles (pago el sábado 28 nov)', '2026-11-28', { name: 'pago_atrasado_cobranza', bodyParams: ['Ana Ruiz', '012345678901234567', 'REF-0042'] }]
  ])('%s → 204 y esa plantilla a su teléfono del CSV', async (_label, dueDay, template) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay } });
    expect(result.status).toBe(204);
    expect(m.creditFindOne).toHaveBeenCalledWith({ numeroCredito: NUMERO, activo: true });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: WAID, template }]]);
  });

  // spec-27: el día de pago y "al corriente" ya no usan los genéricos (portfolioReminderDays.routes.test.ts).

  it.each([
    ['sin teléfono en el CSV', { ...CREDIT, waId: null }, '2026-12-07', { status: 409, error: NO_PHONE }],
    ['crédito inactivo o sin cartera', null, '2026-12-07', { status: 404, error: NOT_FOUND }],
    ['el pago ya cambió', CREDIT, '2026-12-01', { status: 409, error: CHANGED }]
  ])('%s → su error, sin mandar', async (_label, credit, dueDay, { status, error }) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    m.creditFindOne.mockResolvedValue(credit);
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([status, error]);
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });
});

// spec-37 ("Decisiones" 2 y 3, "Bordes" (a) y (b)): la página trae cuántos comprobantes por revisar le cuenta la regla
// de la liga a cada renglón, el total de la Cartera y el de "Sin crédito ligado", con una sola lectura de los
// pendientes; los totales no dependen de la búsqueda; `withProofs=true` deja solo los créditos que tienen alguno.
// spec-40 (Parte B (a), "Decisiones con el inventario de Tests" 2, decisiones 3 y 4, punto 4; texto aprobado por WD):
// el recordatorio de atraso que Meta rechaza responde 502 con su code y título y deja en el chat el mensaje "failed"
// con el error y el crédito (para la tarjeta); sin respuesta de Meta, el 500 genérico y nada guardado.
describe('POST /api/portfolio/:numeroCredito/reminder · Meta no lo acepta (spec-40)', () => {
  it('Graph rechaza con code → 502 META_SEND_FAILED; queda "failed" con su error y su numeroCredito', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    m.sendTemplate.mockRejectedValue(metaRejectionWithBody({ data: { error: { code: 131026, message: 'Message undeliverable' } } }));
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay: '2026-12-07' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([502, {
      message: 'WhatsApp no aceptó el mensaje · 131026: Message undeliverable', code: 'META_SEND_FAILED', metaCode: 131026, metaTitle: 'Message undeliverable'
    }]);
    expect(savedMessages()).toMatchObject([{
      waId: WAID, numeroCredito: NUMERO, status: 'failed', deliveryError: { code: 131026, title: 'Message undeliverable', details: null }
    }]);
  });

  it('sin respuesta de Meta (timeout) → 500 genérico y no se guarda nada', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    m.sendTemplate.mockRejectedValue(metaTimeout());
    const result = await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay: '2026-12-07' } });
    expect([result.status, JSON.parse(result.text), savedMessages()]).toStrictEqual([500, { message: 'Error interno del servidor' }, []]);
  });

  it('mandado → el mensaje lleva el crédito (para el último recordatorio de la tarjeta)', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-07' }));
    m.creditFindOne.mockResolvedValue(CREDIT);
    await portfolioRequest({ method: 'POST', path: `/portfolio/${NUMERO}/reminder`, json: { dueDay: '2026-12-07' } });
    expect(savedMessages()).toMatchObject([{ waId: WAID, numeroCredito: NUMERO, type: 'template', status: 'sent' }]);
  });
});

describe('GET /api/portfolio · los comprobantes por revisar', () => {
  /** Dos pendientes: uno del crédito activo de la página y uno de un teléfono sin crédito. */
  function givenPendingProofs(): void {
    const proof = { mediaUrl: '/x.jpg', status: 'pendiente', createdAt: NOW, updatedAt: NOW };
    m.paymentProofLean.mockResolvedValue([
      { ...proof, _id: new Types.ObjectId(), waId: WAID, numeroCredito: NUMERO },
      { ...proof, _id: new Types.ObjectId(), waId: '525599990000' }
    ]);
    db.distinct.mockResolvedValue([NUMERO]);
    m.creditDistinct.mockResolvedValue([NUMERO]);
    db.aggregate.mockResolvedValue([{ items: [rowAt({ dueDay: '2026-12-07', tab: 'late' })], total: [{ count: 1 }], tabCounts: [{ _id: 'late', count: 1 }], renewalCount: [], latePending: [] }]);
  }

  it('cada renglón con los suyos; el total de la Cartera y "Sin crédito ligado"; solo se leen los pendientes, una vez', async () => {
    givenPendingProofs();
    const body = JSON.parse((await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late&q=zzz' })).text);
    expect([body.items[0].pendingProofs, body.pendingProofsTotal, body.unlinkedPendingProofs]).toStrictEqual([1, 1, 1]);
    expect(m.paymentProofFind.mock.calls).toStrictEqual([[{ status: 'pendiente' }]]);
  });

  it('withProofs=true → la página y su total solo con los créditos que tienen alguno por revisar', async () => {
    givenPendingProofs();
    await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late&withProofs=true' });
    const [[pipeline]] = db.aggregate.mock.calls;
    expect(pipeline?.at(-1)).toMatchObject({ $facet: { total: [{ $match: { tab: 'late', numeroCredito: { $in: [NUMERO] } } }, { $count: 'count' }] } });
  });

  it('sin comprobantes por revisar → 0 en todo', async () => {
    db.aggregate.mockResolvedValue([{ items: [rowAt({ dueDay: '2026-12-07', tab: 'late' })], total: [{ count: 1 }], tabCounts: [], renewalCount: [], latePending: [] }]);
    const body = JSON.parse((await portfolioRequest({ method: 'GET', path: '/portfolio?tab=late' })).text);
    expect([body.items[0].pendingProofs, body.pendingProofsTotal, body.unlinkedPendingProofs]).toStrictEqual([0, 0, 0]);
  });
});
