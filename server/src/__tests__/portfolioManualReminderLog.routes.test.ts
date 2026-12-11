// El botón "Recordatorio" de la Cartera y la bitácora de recordatorios (spec-50 E3 R1, Bordes 7 y "Reenvío manual" de
// WD), por HTTP con el router real; la bitácora es la BD falsa de helpers/paymentReminderLogStore.ts (montada en
// setup/clientes.setup.ts). Hoy es martes 8 de diciembre de 2026 a las 12:00 (México). Esperados literales del spec:
// - el envío manual cuenta como el turno de hoy de su plantilla (antes de las 18:00 el día de pago es DIA_MANANA;
//   desde las 18:00, DIA_TARDE) y queda en la bitácora como ENVIADO por MANUAL: el barrido no lo repite;
// - día de pago: si ya salió (ENVIADO) se reenvía sin tocar la fila; si se está mandando (ENVIANDO) → 409
//   RECORDATORIO_SALIENDO "Este recordatorio se está mandando en este momento.";
// - los demás turnos: ENVIANDO o ENVIADO → 409 RECORDATORIO_YA_ENVIADO "Este recordatorio ya se mandó hoy."; una fila
//   PENDIENTE, NO_ENVIADO u OMITIDO se reclama y se manda;
// - un 409 no gasta el tope de 3 plantillas por hora; si Meta rechaza un turno reclamado, queda NO_ENVIADO con su
//   motivo; si rechaza un reenvío, la bitácora no cambia.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m, withCatalog } from './helpers/clienteModuleMocks.js';
import { metaRejection } from './helpers/metaRejection.js';
import { givenReminderLogRow, reminderLogRows } from './helpers/paymentReminderLogStore.js';
import { CREDIT, PILOTO } from './helpers/pilotoFixtures.js';
import { portfolioRequest } from './helpers/portfolioRoutesHarness.js';
import type { CreditPaymentFixture, PaymentAtInput } from './helpers/portfolioTest.types.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-08T12:00:00-06:00');
const TODAY = '2026-12-08';
const NUMERO = CREDIT.numeroCredito;
const WAID = PILOTO.waId;
const PATH = `/portfolio/${NUMERO}/reminder`;
const SENDING = { message: 'Este recordatorio se está mandando en este momento.', code: 'RECORDATORIO_SALIENDO' };
const ALREADY_SENT = { message: 'Este recordatorio ya se mandó hoy.', code: 'RECORDATORIO_YA_ENVIADO' };
const EARLIER = new Date('2026-12-08T09:00:00-06:00');

/** El pago de cartera del crédito (monto 1,500) con ese día que toca, sin nada aplicado. */
function paymentAt(input: PaymentAtInput): CreditPaymentFixture {
  return {
    _id: new Types.ObjectId(), numeroCredito: NUMERO, revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 1500,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    updatedAt: NOW, ...input.overrides
  };
}

/** "Recordatorio" para el pago de ese día; el status y el body. */
async function remind(input: PaymentAtInput) {
  db.foundLean.mockResolvedValue(paymentAt(input));
  const result = await portfolioRequest({ method: 'POST', path: PATH, json: { dueDay: input.dueDay } });
  const body: unknown = result.text ? JSON.parse(result.text) : null;
  return { status: result.status, body };
}

/** Las filas como [turno, estado, motivo, fuente]. */
function rows() {
  return reminderLogRows.map((row) => [row.turn, row.status, row.reason, row.source]);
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

describe('el envío manual queda en la bitácora como el turno de hoy', () => {
  it('día de pago antes de las 18:00, sin fila → sale y queda DIA_MANANA / ENVIADO / MANUAL', async () => {
    expect((await remind({ dueDay: TODAY })).status).toBe(204);
    expect(rows()).toStrictEqual([['DIA_MANANA', 'ENVIADO', null, 'MANUAL']]);
    expect(reminderLogRows[0]).toMatchObject({ numeroCredito: NUMERO, dueDay: TODAY, day: TODAY });
  });

  it('día de pago desde las 18:00 → cuenta como DIA_TARDE', async () => {
    vi.setSystemTime(new Date('2026-12-08T18:00:00-06:00'));
    await remind({ dueDay: TODAY });
    expect(rows()).toStrictEqual([['DIA_TARDE', 'ENVIADO', null, 'MANUAL']]);
  });

  it('falta 1 día (ANTES_1) con la fila NO_ENVIADO del barrido → se reclama, sale y queda ENVIADO / MANUAL', async () => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: '2026-12-09', turn: 'ANTES_1', day: TODAY, status: 'NO_ENVIADO', reason: 'SIN_TELEFONO' } });
    expect((await remind({ dueDay: '2026-12-09' })).status).toBe(204);
    expect(rows()).toStrictEqual([['ANTES_1', 'ENVIADO', null, 'MANUAL']]);
  });

  it('Meta rechaza el turno reclamado → la respuesta de siempre y la fila NO_ENVIADO / META_RECHAZO', async () => {
    m.sendTemplate.mockRejectedValue(metaRejection({ code: 132001, message: 'template name does not exist' }));
    const result = await remind({ dueDay: '2026-12-09' });
    expect([result.status, rows()]).toStrictEqual([409, [['ANTES_1', 'NO_ENVIADO', 'META_RECHAZO', 'MANUAL']]]);
  });
});

describe('reenvío del día de pago (WD)', () => {
  it('DIA_MANANA ya ENVIADO por el barrido → se reenvía y la fila no cambia (fuente, hora)', async () => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: TODAY, turn: 'DIA_MANANA', day: TODAY, status: 'ENVIADO', source: 'AUTOMATICO', claimedAt: EARLIER, updatedAt: EARLIER } });
    const before = { ...reminderLogRows[0] };
    expect((await remind({ dueDay: TODAY })).status).toBe(204);
    expect([m.sendTemplate.mock.calls.length, reminderLogRows]).toStrictEqual([1, [before]]);
  });

  it('Meta rechaza el reenvío → la respuesta de siempre y la bitácora no cambia', async () => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: TODAY, turn: 'DIA_MANANA', day: TODAY, status: 'ENVIADO', source: 'AUTOMATICO', updatedAt: EARLIER } });
    const before = { ...reminderLogRows[0] };
    m.sendTemplate.mockRejectedValue(metaRejection({ code: 132001, message: 'template name does not exist' }));
    expect((await remind({ dueDay: TODAY })).status).toBe(409);
    expect(reminderLogRows).toStrictEqual([before]);
  });

  it('DIA_MANANA ENVIANDO (el barrido lo está mandando) → 409 RECORDATORIO_SALIENDO, sin mandar', async () => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: TODAY, turn: 'DIA_MANANA', day: TODAY, status: 'ENVIANDO', claimedAt: NOW } });
    expect(await remind({ dueDay: TODAY })).toStrictEqual({ status: 409, body: SENDING });
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });
});

describe('los demás turnos no se repiten', () => {
  it.each(['ENVIANDO', 'ENVIADO'] as const)('falta 1 día (ANTES_1) con la fila %s → 409 RECORDATORIO_YA_ENVIADO, sin mandar', async (status) => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: '2026-12-09', turn: 'ANTES_1', day: TODAY, status } });
    expect(await remind({ dueDay: '2026-12-09' })).toStrictEqual({ status: 409, body: ALREADY_SENT });
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });

  it('un 409 no gasta el tope: 3 rechazos por ya enviado y luego 3 envíos de otro turno salen (el 4º sería el primer 429)', async () => {
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: '2026-12-09', turn: 'ANTES_1', day: TODAY, status: 'ENVIADO' } });
    const statuses: number[] = [];
    // Cada intento 10 s después del anterior (el doble clic del panel es otro tope, spec-48).
    for (let attempt = 0; attempt < 7; attempt += 1) {
      vi.setSystemTime(new Date(NOW.getTime() + attempt * 10_000));
      statuses.push((await remind({ dueDay: attempt < 3 ? '2026-12-09' : TODAY })).status);
    }
    expect(statuses).toStrictEqual([409, 409, 409, 204, 204, 204, 429]);
  });
});
