// La bitácora de recordatorios de pago (spec-50 E3, services/paymentReminderLog.service.ts) sobre la BD falsa de
// helpers/paymentReminderLogStore.ts (la clave única { crédito, pago, turno, día } como el índice de Mongo). Lo que
// manda a Meta (`sendPreparedToMeta`) es la frontera. Esperados literales del spec (sección 2, Bordes 6, P4 corregido,
// R1 F2):
// - se reclama (ENVIANDO, con la hora) solo sin fila o con la fila PENDIENTE: nunca sale dos veces;
// - se termina solo desde ENVIANDO; el tope por hora regresa a PENDIENTE (no llegó a Meta);
// - ENVIANDO de más de 10 min → NO_ENVIADO / ENVIO_INCIERTO (nunca se reenvía solo);
// - al cerrar la ventana, lo PENDIENTE de esos turnos y ese día pasa a NO_ENVIADO con su motivo;
// - ya en Meta: ENVIADO, o NO_ENVIADO con META_RECHAZO (código y título) o ENVIO_INCIERTO (log sin datos personales);
// - el día de arranque: el siguiente día hábil, guardado una vez y nunca sobrescrito.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeReminderSettings, FakeReminderSettingsUpdate } from './helpers/paymentReminderLogTest.types.js';

const fakes = vi.hoisted(() => {
  const settings: FakeReminderSettings[] = [];
  return {
    settings,
    sendPreparedToMeta: vi.fn((_input: object): Promise<void> => Promise.resolve()),
    settingsFindOneAndUpdate: vi.fn((filter: Pick<FakeReminderSettings, 'key'>, update: FakeReminderSettingsUpdate, _options: object) => ({
      lean: () => {
        let doc = settings.find((candidate) => candidate.key === filter.key);
        if (!doc) {
          doc = { key: filter.key, activeFrom: update.$setOnInsert.activeFrom };
          settings.push(doc);
        }
        return Promise.resolve({ ...doc });
      }
    }))
  };
});
const store = await vi.hoisted(async () => import('./helpers/paymentReminderLogStore.js'));
vi.mock('../models/PaymentReminderLog.js', () => store.fakePaymentReminderLogModule);
vi.mock('../models/PaymentReminderSettings.js', () => ({ PaymentReminderSettings: { findOneAndUpdate: fakes.settingsFindOneAndUpdate } }));
vi.mock('../services/dueReminder.service.js', () => ({ sendPreparedToMeta: fakes.sendPreparedToMeta }));

import { MetaSendError } from '../errors/MetaErrores.js';
import {
  claimReminder,
  closeReminderWindow,
  ensureRemindersActiveFrom,
  expireStaleSending,
  finishReminder,
  markReminderPending,
  readNotSentReminders,
  recordReminderNotSent,
  returnReminderToPending,
  sendClaimedReminder
} from '../services/paymentReminderLog.service.js';
import type { PreparedDueReminder } from '../types/dueReminder.types.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { givenReminderLogRow, reminderLogRows, resetReminderLog } from './helpers/paymentReminderLogStore.js';

const NOW = new Date('2026-12-16T16:00:00.000Z');
const KEY = { numeroCredito: '000123', dueDay: '2026-12-16', turn: 'DIA_MANANA', day: '2026-12-16' } as const;
const MINUTE_MS = 60_000;
const PREPARED: PreparedDueReminder = {
  kind: 'GENERIC',
  message: { waId: '525512345678', kind: 'atraso', numeroCredito: '000123', fields: { nombre: 'Ana', fecha: 'martes 15', monto: '$750', clabe: '0121', referencia: 'REF' } }
};

/** La fila de la clave de prueba (sin `_id` ni fechas), o `undefined`. */
function storedRow() {
  const row = reminderLogRows.find((candidate) => candidate.turn === KEY.turn && candidate.numeroCredito === KEY.numeroCredito);
  if (!row) return undefined;
  const { status, reason, missingFields, metaReason, source, claimedAt } = row;
  return { status, reason, missingFields, metaReason, source, claimedAt };
}

beforeEach(() => {
  resetReminderLog();
  fakes.settings.length = 0;
  fakes.sendPreparedToMeta.mockReset();
  fakes.sendPreparedToMeta.mockResolvedValue(undefined);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('reclamar un turno (nunca sale dos veces)', () => {
  it('sin fila → true: queda ENVIANDO con la hora, automático', async () => {
    expect(await claimReminder({ key: KEY, now: NOW })).toBe(true);
    expect(storedRow()).toStrictEqual({ status: 'ENVIANDO', reason: null, missingFields: [], metaReason: null, source: 'AUTOMATICO', claimedAt: NOW });
  });

  it('PENDIENTE (llegó al tope) → true y se limpia el motivo', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'PENDIENTE', reason: 'TOPE_PLANTILLAS' } });
    expect(await claimReminder({ key: KEY, now: NOW })).toBe(true);
    expect(storedRow()).toMatchObject({ status: 'ENVIANDO', reason: null, claimedAt: NOW });
  });

  it.each(['ENVIANDO', 'ENVIADO', 'NO_ENVIADO', 'OMITIDO'] as const)('%s → false y la fila no cambia', async (status) => {
    givenReminderLogRow({ row: { ...KEY, status } });
    expect(await claimReminder({ key: KEY, now: NOW })).toBe(false);
    expect([reminderLogRows.length, storedRow()?.status]).toStrictEqual([1, status]);
  });
});

describe('pendiente, regreso al pendiente y fin', () => {
  it('sin teléfono / faltan datos: sin fila → PENDIENTE con su motivo y los datos que faltan', async () => {
    await markReminderPending({ key: KEY, reason: 'FALTAN_DATOS', missingFields: ['clabe', 'referencia'] });
    expect(storedRow()).toMatchObject({ status: 'PENDIENTE', reason: 'FALTAN_DATOS', missingFields: ['clabe', 'referencia'], source: 'AUTOMATICO' });
  });

  it('marcar pendiente una fila ya reclamada no la toca', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'ENVIANDO', claimedAt: NOW } });
    await markReminderPending({ key: KEY, reason: 'SIN_TELEFONO', missingFields: [] });
    expect(storedRow()).toMatchObject({ status: 'ENVIANDO', reason: null });
  });

  it('el tope por hora regresa una fila ENVIANDO a PENDIENTE / TOPE_PLANTILLAS, sin hora de reclamo', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'ENVIANDO', claimedAt: NOW } });
    await returnReminderToPending({ key: KEY, reason: 'TOPE_PLANTILLAS', missingFields: [] });
    expect(storedRow()).toMatchObject({ status: 'PENDIENTE', reason: 'TOPE_PLANTILLAS', claimedAt: null });
  });

  it('terminar solo desde ENVIANDO: una fila PENDIENTE no pasa a ENVIADO', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'PENDIENTE' } });
    await finishReminder({ key: KEY, status: 'ENVIADO', reason: null, metaReason: null });
    expect(storedRow()?.status).toBe('PENDIENTE');
  });
});

describe('ENVIANDO atorado (la pasada se cortó a media llamada)', () => {
  it('reclamado hace 10 min y 1 s → NO_ENVIADO / ENVIO_INCIERTO; hace 10 min justos o menos, se queda', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'ENVIANDO', claimedAt: new Date(NOW.getTime() - 10 * MINUTE_MS - 1000) } });
    givenReminderLogRow({ row: { ...KEY, turn: 'ATRASO_1', status: 'ENVIANDO', claimedAt: new Date(NOW.getTime() - 10 * MINUTE_MS) } });
    givenReminderLogRow({ row: { ...KEY, turn: 'MOROSO', status: 'ENVIANDO', claimedAt: new Date(NOW.getTime() - 9 * MINUTE_MS) } });
    expect(await expireStaleSending({ now: NOW })).toBe(1);
    expect(reminderLogRows.map((row) => [row.turn, row.status, row.reason])).toStrictEqual([
      ['DIA_MANANA', 'NO_ENVIADO', 'ENVIO_INCIERTO'], ['ATRASO_1', 'ENVIANDO', null], ['MOROSO', 'ENVIANDO', null]
    ]);
  });
});

describe('cerrar la ventana', () => {
  it('lo PENDIENTE de esos turnos y ese día pasa a NO_ENVIADO con su motivo; otro turno u otro día no', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'PENDIENTE', reason: 'TOPE_PLANTILLAS' } });
    givenReminderLogRow({ row: { ...KEY, turn: 'DIA_TARDE', status: 'PENDIENTE', reason: 'SIN_TELEFONO' } });
    givenReminderLogRow({ row: { ...KEY, day: '2026-12-15', status: 'PENDIENTE', reason: 'SIN_TELEFONO' } });
    await closeReminderWindow({ day: '2026-12-16', turns: ['ANTES_2', 'ANTES_1', 'DIA_MANANA', 'ATRASO_1', 'ATRASO_2', 'MOROSO'] });
    expect(reminderLogRows.map((row) => [row.turn, row.day, row.status, row.reason])).toStrictEqual([
      ['DIA_MANANA', '2026-12-16', 'NO_ENVIADO', 'TOPE_PLANTILLAS'],
      ['DIA_TARDE', '2026-12-16', 'PENDIENTE', 'SIN_TELEFONO'],
      ['DIA_MANANA', '2026-12-15', 'PENDIENTE', 'SIN_TELEFONO']
    ]);
  });

  it('un turno sin fila al cerrar → NO_ENVIADO con su motivo; si ya había fila, no se toca (ni truena)', async () => {
    await recordReminderNotSent({ key: KEY, reason: 'FUERA_DE_VENTANA', missingFields: [] });
    await expect(recordReminderNotSent({ key: KEY, reason: 'SIN_TELEFONO', missingFields: [] })).resolves.toBeUndefined();
    expect([reminderLogRows.length, storedRow()?.status, storedRow()?.reason]).toStrictEqual([1, 'NO_ENVIADO', 'FUERA_DE_VENTANA']);
  });
});

describe('mandar un turno ya reclamado', () => {
  beforeEach(() => {
    givenReminderLogRow({ row: { ...KEY, status: 'ENVIANDO', claimedAt: NOW } });
  });

  it('Meta lo acepta → ENVIADO; se manda con quién lo manda', async () => {
    expect(await sendClaimedReminder({ key: KEY, prepared: PREPARED, sentBy: 'SWEEP' })).toStrictEqual({ kind: 'SENT' });
    expect(fakes.sendPreparedToMeta.mock.calls).toStrictEqual([[{ prepared: PREPARED, sentBy: 'SWEEP' }]]);
    expect(storedRow()?.status).toBe('ENVIADO');
  });

  it('Meta lo rechaza → NO_ENVIADO / META_RECHAZO con código y título; regresa el error original', async () => {
    const error = new MetaSendError({ metaCode: 131026, metaTitle: 'Message undeliverable' });
    fakes.sendPreparedToMeta.mockRejectedValueOnce(error);
    expect(await sendClaimedReminder({ key: KEY, prepared: PREPARED, sentBy: 'TEAM' })).toStrictEqual({
      kind: 'FAILED', error, failure: { reason: 'META_RECHAZO', metaReason: '131026: Message undeliverable' }
    });
    expect(storedRow()).toMatchObject({ status: 'NO_ENVIADO', reason: 'META_RECHAZO', metaReason: '131026: Message undeliverable' });
  });

  it('timeout o red → NO_ENVIADO / ENVIO_INCIERTO y un error en el log sin el teléfono', async () => {
    fakes.sendPreparedToMeta.mockRejectedValueOnce(new Error('timeout enviando a 525512345678'));
    const outcome = await sendClaimedReminder({ key: KEY, prepared: PREPARED, sentBy: 'SWEEP' });
    expect([outcome.kind, storedRow()?.status, storedRow()?.reason]).toStrictEqual(['FAILED', 'NO_ENVIADO', 'ENVIO_INCIERTO']);
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ message: 'Envío de recordatorio incierto' }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'error' }))).not.toMatch(/5512345678/);
  });
});

describe('el día de arranque de los recordatorios', () => {
  it('la primera vez (viernes 18 de diciembre de 2026) → el siguiente día hábil, lunes 21; se guarda con $setOnInsert', async () => {
    expect(await ensureRemindersActiveFrom({ now: new Date('2026-12-18T18:00:00.000Z') })).toBe('2026-12-21');
    expect(fakes.settingsFindOneAndUpdate.mock.calls[0]).toStrictEqual([
      { key: 'PAYMENT_REMINDERS' }, { $setOnInsert: { activeFrom: '2026-12-21' } }, { upsert: true, returnDocument: 'after' }
    ]);
  });

  it('ya guardado → el mismo día, nunca se sobrescribe', async () => {
    fakes.settings.push({ key: 'PAYMENT_REMINDERS', activeFrom: '2026-12-17' });
    expect(await ensureRemindersActiveFrom({ now: new Date('2027-01-05T18:00:00.000Z') })).toBe('2026-12-17');
    expect(fakes.settings).toStrictEqual([{ key: 'PAYMENT_REMINDERS', activeFrom: '2026-12-17' }]);
  });
});

describe('"Recordatorios no enviados" de un día', () => {
  it('solo los NO_ENVIADO de ese día, del más viejo al más nuevo', async () => {
    givenReminderLogRow({ row: { ...KEY, status: 'NO_ENVIADO', reason: 'SIN_TELEFONO', updatedAt: new Date('2026-12-16T18:00:00.000Z') } });
    givenReminderLogRow({ row: { ...KEY, turn: 'MOROSO', status: 'NO_ENVIADO', reason: 'FUERA_DE_VENTANA', updatedAt: new Date('2026-12-16T17:00:00.000Z') } });
    givenReminderLogRow({ row: { ...KEY, turn: 'ATRASO_1', status: 'ENVIADO' } });
    givenReminderLogRow({ row: { ...KEY, day: '2026-12-15', status: 'NO_ENVIADO', reason: 'SIN_TELEFONO' } });
    const rows = await readNotSentReminders({ day: '2026-12-16' });
    expect(rows.map((row) => row.turn)).toStrictEqual(['MOROSO', 'DIA_MANANA']);
    const find = store.fakePaymentReminderLogModule.PaymentReminderLog.find;
    expect(find.mock.calls[0]?.[0]).toStrictEqual({ day: '2026-12-16', status: 'NO_ENVIADO' });
  });
});
