// "Recordatorio" de la Cartera con las plantillas del piloto (spec-27, aprobado por WD), por HTTP con el router real.
// Frontera falsa: setup/clientes.setup.ts (Credit, ClienteCredito, Message, WhatsApp) y CreditPayment
// (helpers/creditPaymentMocks.ts); router, Zod, services, mappers y errorHandler reales. Esperados desde spec-27:
// - "Regla": faltan más de 2 días → 409 "Aún no toca"; −2 → faltan_dos_dias_pago_racha; −1 → streak_alert; día de
//   pago → due_date_action (el atraso sigue con los genéricos: portfolio.routes.test).
// - "Datos de la plantilla": el nombre de Credit, el monto `amountDueOf`, la fecha `formatSpanishDay` del dueDay y la
//   racha de ClienteCredito; el armado es el del piloto (pilotoTemplate.mapper.test) y se guarda en el chat.
// - "Beneficio" (spec-50 E2, cambio declarado): ya no viene en el body (estricto: un `benefit` → 400 DATOS_INVALIDOS); la
//   plantilla de −2 usa el guardado del crédito (`reminderPrefs.benefit`) o, sin él, "diferentes plazos en tu próximo
//   crédito". FALTA_BENEFICIO_RECORDATORIO ya no existe.
// - Días HÁBILES (spec-50 E2, cambio declarado, Borde 8): faltan más de 2 hábiles → aún no toca; en un día inhábil → 409
//   DIA_INHABIL "Hoy no es día hábil: no se mandan recordatorios.", sin mandar nada.
// - "Faltan datos del piloto": sin ClienteCredito activo → 409 SIN_DATOS_PILOTO. "Inventario" (1): monto en 0 → 409
//   SIN_MONTO_POR_COBRAR, sin mandar nada.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m, savedMessages, withCatalog } from './helpers/clienteModuleMocks.js';
import { metaRejection } from './helpers/metaRejection.js';
import { CREDIT, PILOTO } from './helpers/pilotoFixtures.js';
import { portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { CreditPaymentFixture, PaymentAtInput } from './helpers/portfolioTest.types.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-08T18:00:00.000Z');
const NUMERO = CREDIT.numeroCredito;
const WAID = PILOTO.waId;
const PLAZOS = 'diferentes plazos en tu próximo crédito';
const MONTO_ALTO = 'un monto más alto para tu próximo crédito';
const PATH = `/portfolio/${NUMERO}/reminder`;
const NOT_YET = { message: 'Aún no toca: se puede mandar desde 2 días antes', code: 'RECORDATORIO_AUN_NO' };
const NOT_BUSINESS_DAY = { message: 'Hoy no es día hábil: no se mandan recordatorios.', code: 'DIA_INHABIL' };
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
// spec-33 (cambio declarado, "Decisiones técnicas"): la racha se calcula sola, el texto ya no la pide.
const NO_PILOT = { message: 'No se puede mandar: a este cliente le falta nivel y límite. Cárgalos en el CSV de Créditos', code: 'SIN_DATOS_PILOTO' };
const NO_AMOUNT = { message: 'Este pago ya no tiene monto por cobrar; revisa la Cartera', code: 'SIN_MONTO_POR_COBRAR' };

/** El pago de cartera del crédito (monto 1,500) con ese día que toca, sin nada aplicado. */
function paymentAt(input: PaymentAtInput): CreditPaymentFixture {
  return {
    _id: new Types.ObjectId(), numeroCredito: NUMERO, revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 1500,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    updatedAt: NOW, ...input.overrides
  };
}

/** Nada salió por Meta (ni plantilla del piloto ni genérico). */
function expectNothingSent(): void {
  // spec-34: los recordatorios genéricos también salen por `sendTemplate`, así que basta con él.
  expect(m.sendTemplate).not.toHaveBeenCalled();
  expect(savedMessages()).toStrictEqual([]);
}

beforeEach(() => {
  resetCreditPaymentDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  withCatalog({ credits: [{ ...CREDIT, waId: WAID }], clientes: [PILOTO] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('spec-27 · faltan más de 2 días → aún no toca', () => {
  // Hoy es martes 8 de diciembre de 2026: con pago el viernes 11 faltan 3 días hábiles (mar, mié, jue).
  it.each([['faltan 3 días hábiles', '2026-12-11'], ['faltan 10 días', '2026-12-18']])('%s → 409 RECORDATORIO_AUN_NO, sin mandar', async (_label, dueDay) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, NOT_YET]);
    expectNothingSent();
  });
});

describe('spec-27 · de −2 al día de pago → la plantilla del piloto', () => {
  it.each([[PLAZOS], [MONTO_ALTO]] as const)('faltan 2 días con "%s" guardado → faltan_dos_dias_pago_racha: primer nombre, monto, racha y ese beneficio', async (benefit) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-10', overrides: { reminderPrefs: { withAgreement: null, benefit } } }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-10' } });
    expect(result.status).toBe(204);
    const bodyParams = ['ANA', '1,500', '4', benefit];
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: WAID, template: { name: 'faltan_dos_dias_pago_racha', bodyParams } }]]);
    expect(savedMessages()).toMatchObject([{ waId: WAID, type: 'template', metadata: { template: 'faltan_dos_dias_pago_racha', variables: bodyParams } }]);
  });

  it.each([
    ['falta 1 día', '2026-12-09', { name: 'streak_alert', bodyParams: ['RUIZ LOPEZ ANA MARIA', '1,500', 'miércoles 9 de diciembre', '4', '4'], headerText: 'ANA' }],
    ['día de pago', '2026-12-08', { name: 'due_date_action', bodyParams: ['RUIZ LOPEZ ANA MARIA', '$1,500', 'martes 8 de diciembre', '4'] }]
  ])('%s → su plantilla con la fecha en español', async (_label, dueDay, sent) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay } });
    expect(result.status).toBe(204);
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: WAID, template: sent }]]);
    expect(savedMessages()).toMatchObject([{ waId: WAID, type: 'template', metadata: { template: sent.name, variables: sent.bodyParams } }]);
  });

  it('faltan 2 días y el crédito no guarda beneficio (documento de antes de spec-50) → "diferentes plazos en tu próximo crédito"', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-10' }));
    await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-10' } });
    expect(m.sendTemplate.mock.calls[0]?.[0]?.template?.bodyParams?.[3]).toBe(PLAZOS);
  });

  it('el monto es el que toca (`amountDueOf`: el actualizado si lo hay), no lo pendiente', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-08', overrides: { currentAmount: 2000, appliedTotal: 500 } }));
    await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } });
    expect(m.sendTemplate.mock.calls[0]?.[0]?.template?.bodyParams?.[1]).toBe('$2,000');
  });
});

describe('spec-50 E2 · en un día inhábil no se manda ningún recordatorio (WD)', () => {
  it.each([
    { label: 'sábado 12 de diciembre (pago el viernes 11: no es atraso)', now: '2026-12-12T18:00:00.000Z', dueDay: '2026-12-11' },
    { label: 'domingo 13 de diciembre, con pago el lunes 14', now: '2026-12-13T18:00:00.000Z', dueDay: '2026-12-14' },
    { label: 'viernes 25 de diciembre (festivo), su propio día de pago', now: '2026-12-25T18:00:00.000Z', dueDay: '2026-12-25' }
  ])('$label → 409 DIA_INHABIL con su texto, sin mandar', async ({ now, dueDay }) => {
    vi.setSystemTime(new Date(now));
    db.foundLean.mockResolvedValue(paymentAt({ dueDay }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, NOT_BUSINESS_DAY]);
    expectNothingSent();
  });
});

describe('spec-27 · no se manda', () => {
  // spec-50 E2: el body es estricto; el beneficio, aunque sea una de las 2 opciones, ya no se manda ahí.
  it.each([
    ['−2 con un beneficio en el body', { dueDay: '2026-12-10', benefit: PLAZOS }, 400, INVALID_DATA],
    ['−1 con un beneficio en el body', { dueDay: '2026-12-09', benefit: MONTO_ALTO }, 400, INVALID_DATA]
  ])('%s → %i', async (_label, json, status, error) => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: json.dueDay }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([status, error]);
    expectNothingSent();
  });

  it.each([
    ['sin ClienteCredito', []],
    ['con ClienteCredito inactivo', [{ ...PILOTO, activo: false }]]
  ])('%s → 409 SIN_DATOS_PILOTO, sin mandar', async (_label, clientes) => {
    withCatalog({ credits: [{ ...CREDIT, waId: WAID }], clientes });
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-09' }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-09' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, NO_PILOT]);
    expectNothingSent();
  });

  it('monto en 0 → 409 SIN_MONTO_POR_COBRAR, sin mandar (nunca el "Escribe el monto" del piloto)', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-08', overrides: { currentAmount: 0 } }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, NO_AMOUNT]);
    expectNothingSent();
  });
});

// spec-40 (punto 9): el recordatorio del piloto que Meta rechaza conserva su PilotoError 409 de siempre; desde la
// Cartera además queda en el chat el mensaje "failed" con su error y su crédito.
describe('spec-40 · Meta rechaza la plantilla del piloto desde la Cartera', () => {
  it('→ el mismo 409 de siempre y el mensaje "failed" con su error y su numeroCredito', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-08' }));
    m.sendTemplate.mockRejectedValue(metaRejection({ code: 132001, message: 'template name does not exist' }));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } });
    expect([result.status, JSON.parse(result.text).code]).toStrictEqual([409, 'META_PLANTILLA_NO_EXISTE']);
    expect(savedMessages()).toMatchObject([{ waId: WAID, numeroCredito: NUMERO, status: 'failed', deliveryError: { code: 132001 } }]);
  });
});

// spec-48 (M4, corrección de WD "el tope es de PLANTILLAS" y decisión 4 del Arquitecto): el recordatorio de la Cartera
// es plantilla: 3 por cliente por hora; cuenta el intento antes de mandar, aunque Meta lo rechace. Cada intento va 10 s
// después del anterior (el doble clic es aparte).
describe('spec-48 · 3 plantillas por cliente por hora', () => {
  it('3 recordatorios que Meta rechaza cuentan; el 4º → 429 con su texto y sin mandar nada', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-08' }));
    m.sendTemplate.mockRejectedValue(metaRejection({ code: 132001, message: 'template name does not exist' }));
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      vi.setSystemTime(new Date(NOW.getTime() + attempt * 10_000));
      statuses.push((await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } })).status);
    }
    expect(statuses).toStrictEqual([409, 409, 409, 429]);
    expect(m.sendTemplate).toHaveBeenCalledTimes(3);
  });

  it('el 4º a los 30 s del primero → espera 3570 s: "Podrás mandar otra en 60 minutos."', async () => {
    db.foundLean.mockResolvedValue(paymentAt({ dueDay: '2026-12-08' }));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      vi.setSystemTime(new Date(NOW.getTime() + attempt * 10_000));
      await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } });
    }
    vi.setSystemTime(new Date(NOW.getTime() + 30_000));
    const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: '2026-12-08' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([429, {
      message: 'Ya se le mandaron 3 plantillas a este cliente en la última hora. Podrás mandar otra en 60 minutos.',
      code: 'DEMASIADOS_INTENTOS',
      retryAfterSeconds: 3570
    }]);
  });
});
