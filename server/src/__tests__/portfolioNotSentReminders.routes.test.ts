// "Recordatorios no enviados" de la Cartera (spec-50 E3, §4), por HTTP con el router REAL de la Cartera, requireAuth
// real, Zod, el service y el mapper reales sobre la BD falsa de la bitácora (helpers/paymentReminderLogStore.ts,
// montada en setup/clientes.setup.ts). Hoy es miércoles 16 de diciembre de 2026. Esperados literales del spec:
// - privada (sin token → 401);
// - los NO_ENVIADO del día (por defecto hoy; `?day=` otro día), en el orden de los turnos y luego por crédito, con
//   motivo, datos que faltan, motivo de Meta y la hora ISO; lo enviado, omitido o pendiente no sale;
// - un día mal escrito, que no existe o una llave de más → 400 DATOS_INVALIDOS.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { parseJson } from './helpers/json.js';
import { givenReminderLogRow } from './helpers/paymentReminderLogStore.js';
import { portfolioRequest } from './helpers/portfolioRoutesHarness.js';

const NOW = new Date('2026-12-16T21:00:00-06:00');
const PATH = '/portfolio/reminders/not-sent';
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const AT = new Date('2026-12-16T12:05:00-06:00');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  const today = { dueDay: '2026-12-16', day: '2026-12-16', updatedAt: AT };
  givenReminderLogRow({ row: { ...today, numeroCredito: '000900', turn: 'MOROSO', dueDay: '2026-12-10', status: 'NO_ENVIADO', reason: 'SIN_TELEFONO' } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000123', turn: 'DIA_TARDE', status: 'NO_ENVIADO', reason: 'META_RECHAZO', metaReason: '131026: Message undeliverable' } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000456', turn: 'ANTES_2', dueDay: '2026-12-18', status: 'NO_ENVIADO', reason: 'FALTAN_DATOS', missingFields: ['racha'] } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000777', turn: 'DIA_MANANA', status: 'ENVIADO' } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000778', turn: 'DIA_TARDE', status: 'OMITIDO' } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000779', turn: 'ATRASO_1', status: 'PENDIENTE', reason: 'TOPE_PLANTILLAS' } });
  givenReminderLogRow({ row: { ...today, numeroCredito: '000555', turn: 'ATRASO_1', day: '2026-12-15', status: 'NO_ENVIADO', reason: 'FUERA_DE_VENTANA' } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('GET /api/portfolio/reminders/not-sent', () => {
  it('sin token → 401', async () => {
    expect((await portfolioRequest({ method: 'GET', path: PATH, authorization: null })).status).toBe(401);
  });

  it('sin día → los NO_ENVIADO de hoy, en el orden de los turnos', async () => {
    const result = await portfolioRequest({ method: 'GET', path: PATH });
    expect([result.status, parseJson(result.text)]).toStrictEqual([200, {
      day: '2026-12-16',
      items: [
        // spec-55 E2 (cambio declarado): cada renglón lleva `level` (null salvo el gancho sin imagen del nivel).
        { numeroCredito: '000456', turn: 'ANTES_2', reason: 'FALTAN_DATOS', missingFields: ['racha'], metaReason: null, level: null, at: AT.toISOString() },
        { numeroCredito: '000123', turn: 'DIA_TARDE', reason: 'META_RECHAZO', missingFields: [], metaReason: '131026: Message undeliverable', level: null, at: AT.toISOString() },
        { numeroCredito: '000900', turn: 'MOROSO', reason: 'SIN_TELEFONO', missingFields: [], metaReason: null, level: null, at: AT.toISOString() }
      ]
    }]);
  });

  it('?day=2026-12-15 → los de ese día', async () => {
    const result = await portfolioRequest({ method: 'GET', path: `${PATH}?day=2026-12-15` });
    expect(parseJson(result.text)).toMatchObject({ day: '2026-12-15', items: [{ numeroCredito: '000555', turn: 'ATRASO_1', reason: 'FUERA_DE_VENTANA' }] });
  });

  it.each(['?day=15/12/2026', '?day=2026-02-30', '?day=2026-12-15&x=1'])('%s → 400 DATOS_INVALIDOS', async (query) => {
    const result = await portfolioRequest({ method: 'GET', path: `${PATH}${query}` });
    expect([result.status, parseJson(result.text)]).toStrictEqual([400, INVALID_DATA]);
  });
});
