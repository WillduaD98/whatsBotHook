// El gancho de renovación en el barrido (spec-55 E2) con la bitácora real (paymentReminderLog.service sobre
// helpers/paymentReminderLogStore.ts, con el índice único parcial de `hookOnceKey`), los mappers reales y el tope de 3
// plantillas por hora real. Frontera: a quién le toca y qué le falta (renewalHook.service: sus piezas se prueban
// aparte), el envío a Meta (dueReminder.service: sube la imagen y manda), las lecturas de pagos y bloqueos, el
// calendario y node-cron. Hoy es miércoles 16 de diciembre de 2026 (hora de México). Esperados del spec ("Bordes de E2",
// "Inventario de E2", "Correcciones por notas del Revisor" y "Respuestas de WD para E2"):
// - ventana de la mañana (9:00–12:00), después de los recordatorios de pago;
// - una sola vez ENVIADO por crédito (`hookOnceKey`): enviado o incierto lo conservan; no enviado con un motivo que se
//   reintenta (la subida de la imagen falló) o el tope por hora lo sueltan;
// - sin la imagen del nivel → PENDIENTE y al cierre NO_ENVIADO FALTA_IMAGEN_NIVEL con su nivel (al reporte);
// - bloqueado, límite 0 o sin crédito activo → sin fila (no va al reporte).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import type { DueReminderOutcome, PreparedDueReminder } from '../types/dueReminder.types.js';
import type { ReminderTarget, SweepReadiness } from '../types/paymentReminderLog.types.js';
import type { SweepPassInput } from './helpers/paymentReminderLogTest.types.js';

const fakes = vi.hoisted(() => ({
  schedule: vi.fn((_expression: string, _task: () => Promise<void>) => ({})),
  loadCalendarOverrides: vi.fn((): Promise<void> => Promise.resolve()),
  readDueReminder: vi.fn((_input: object): Promise<DueReminderOutcome> => Promise.resolve({ kind: 'BLOCKED', code: 'RECORDATORIO_AUN_NO', waId: null })),
  sendPreparedToMeta: vi.fn((_input: object): Promise<void> => Promise.resolve()),
  readUnsettledPayments: vi.fn((_input: object): Promise<CreditPaymentLean[]> => Promise.resolve([])),
  isBlockedContact: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  hasProofToday: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  hasProofInReview: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  readHookTargets: vi.fn((_input: object): Promise<ReminderTarget[]> => Promise.resolve([])),
  readHookReadiness: vi.fn((_input: object): Promise<SweepReadiness> => Promise.resolve({ kind: 'SKIP' }))
}));
const store = await vi.hoisted(async () => import('./helpers/paymentReminderLogStore.js'));
vi.mock('node-cron', () => ({ default: { schedule: fakes.schedule } }));
vi.mock('../services/nonWorkingDay.service.js', () => ({ loadCalendarOverrides: fakes.loadCalendarOverrides }));
vi.mock('../services/dueReminder.service.js', () => ({ readDueReminder: fakes.readDueReminder, sendPreparedToMeta: fakes.sendPreparedToMeta }));
vi.mock('../services/paymentReminderTargets.service.js', () => ({
  readUnsettledPayments: fakes.readUnsettledPayments, isBlockedContact: fakes.isBlockedContact, hasProofToday: fakes.hasProofToday,
  hasProofInReview: fakes.hasProofInReview
}));
vi.mock('../services/renewalHook.service.js', () => ({ readHookTargets: fakes.readHookTargets, readHookReadiness: fakes.readHookReadiness }));
vi.mock('../models/PaymentReminderLog.js', () => store.fakePaymentReminderLogModule);
// spec-56 E1b-1: el barrido lee la marca de carga en curso (helpers/systemFlagStore.ts); sin marca, corre como siempre.
const systemFlags = await vi.hoisted(async () => import('./helpers/systemFlagStore.js'));
vi.mock('../models/SystemFlag.js', () => systemFlags.fakeSystemFlagModule);
vi.mock('../models/PaymentReminderSettings.js', () => ({
  PaymentReminderSettings: { findOneAndUpdate: () => ({ lean: () => Promise.resolve({ key: 'PAYMENT_REMINDERS', activeFrom: '2026-12-01' }) }) }
}));

import { givenReminderLogRow, reminderLogRows, resetReminderLog } from './helpers/paymentReminderLogStore.js';

const TODAY = '2026-12-16';
const HOOK_WAID = '525511112222';
const LATE_WAID = '525512345678';
/** El pago del crédito 000777, en su último pago (vence el viernes 18). */
const HOOK_PAYMENT: CreditPaymentLean = {
  _id: new Types.ObjectId(), numeroCredito: '000777', revision: 0, scheduledDay: '2026-12-18', dueDay: '2026-12-18', originalAmount: 900,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
  streakEffects: [], progressBase: null, settledAt: null, updatedAt: new Date('2026-12-16T15:00:00.000Z')
};
const HOOK_TARGET: ReminderTarget = { key: { numeroCredito: '000777', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION', day: TODAY }, payment: HOOK_PAYMENT };
const PREPARED_HOOK: PreparedDueReminder = {
  kind: 'PILOTO',
  message: { waId: HOOK_WAID, numeroCredito: '000777', client: { name: 'PEREZ LUIS', streak: 6, level: 3, limit: 9000 }, template: { name: 'prox_credito_gancho' } }
};
const READY_HOOK: SweepReadiness = { kind: 'READY', prepared: PREPARED_HOOK, waId: HOOK_WAID };
/** Un recordatorio de atraso de otro crédito (000123), para el orden de la ventana. */
const PREPARED_LATE: PreparedDueReminder = {
  kind: 'GENERIC',
  message: { waId: LATE_WAID, kind: 'atraso', numeroCredito: '000123', fields: { nombre: 'Ana Ruiz', fecha: 'martes 15 de diciembre', monto: '$750', clabe: '012180001234567890', referencia: 'REF-123' } }
};
let sweep: () => Promise<void>;

/** Una pasada del barrido a esa hora. */
async function passAt(input: SweepPassInput): Promise<void> {
  vi.setSystemTime(new Date(input.at));
  await sweep();
}

/** Las filas del gancho como [estado, motivo, nivel, hookOnceKey]. */
function hookRows() {
  return reminderLogRows.filter((row) => row.turn === 'GANCHO_RENOVACION').map((row) => [row.status, row.reason, row.level, row.hookOnceKey ?? null]);
}

beforeEach(async () => {
  systemFlags.resetSystemFlags();
  resetReminderLog();
  for (const fake of Object.values(fakes)) fake.mockClear();
  fakes.sendPreparedToMeta.mockReset();
  fakes.sendPreparedToMeta.mockResolvedValue(undefined);
  fakes.readUnsettledPayments.mockResolvedValue([]);
  fakes.readDueReminder.mockResolvedValue({ kind: 'BLOCKED', code: 'RECORDATORIO_AUN_NO', waId: null });
  fakes.readHookTargets.mockResolvedValue([HOOK_TARGET]);
  fakes.readHookReadiness.mockResolvedValue(READY_HOOK);
  fakes.isBlockedContact.mockResolvedValue(false);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-16T08:00:00-06:00'));
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.resetModules();
  const { startPaymentReminderSweep } = await import('../services/paymentReminderSweep.service.js');
  await startPaymentReminderSweep();
  const task = fakes.schedule.mock.calls.at(-1)?.[1];
  if (!task) throw new Error('el barrido no se programó');
  sweep = task;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('el gancho en la ventana de la mañana', () => {
  it('9:00 → sale después de los recordatorios de pago y queda ENVIADO con su "una sola vez"', async () => {
    fakes.readUnsettledPayments.mockResolvedValue([{ ...HOOK_PAYMENT, _id: new Types.ObjectId(), numeroCredito: '000123', dueDay: '2026-12-15', scheduledDay: '2026-12-15' }]);
    fakes.readDueReminder.mockResolvedValue({ kind: 'READY', prepared: PREPARED_LATE });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta.mock.calls).toStrictEqual([[{ prepared: PREPARED_LATE, sentBy: 'SWEEP' }], [{ prepared: PREPARED_HOOK, sentBy: 'SWEEP' }]]);
    expect(hookRows()).toStrictEqual([['ENVIADO', null, null, '000777']]);
    expect(reminderLogRows.find((row) => row.turn === 'GANCHO_RENOVACION')).toMatchObject({ numeroCredito: '000777', dueDay: '2026-12-18', day: TODAY, source: 'AUTOMATICO' });
  });

  it('8:55 → nada; en la tarde (18:00) → no le toca a nadie', async () => {
    await passAt({ at: '2026-12-16T08:55:00-06:00' });
    await passAt({ at: '2026-12-16T18:00:00-06:00' });
    expect(hookRows().filter(([status]) => status !== 'NO_ENVIADO')).toStrictEqual([]);
    expect(fakes.sendPreparedToMeta).not.toHaveBeenCalledWith({ prepared: PREPARED_HOOK, sentBy: 'SWEEP' });
  });

  it('sin la imagen del nivel 3 → PENDIENTE con su nivel; al cerrar (12:00) → NO_ENVIADO FALTA_IMAGEN_NIVEL nivel 3', async () => {
    fakes.readHookReadiness.mockResolvedValue({ kind: 'NOT_READY', reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], waId: HOOK_WAID, level: 3 });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(hookRows()).toStrictEqual([['PENDIENTE', 'FALTA_IMAGEN_NIVEL', 3, null]]);
    await passAt({ at: '2026-12-16T12:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, hookRows()]).toStrictEqual([0, [['NO_ENVIADO', 'FALTA_IMAGEN_NIVEL', 3, null]]]);
  });

  it('server caído toda la mañana: al cerrar sin fila y sin imagen → NO_ENVIADO FALTA_IMAGEN_NIVEL nivel 3', async () => {
    fakes.readHookReadiness.mockResolvedValue({ kind: 'NOT_READY', reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], waId: HOOK_WAID, level: 3 });
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect(hookRows()).toStrictEqual([['NO_ENVIADO', 'FALTA_IMAGEN_NIVEL', 3, null]]);
  });

  it.each([
    ['bloqueado', () => fakes.isBlockedContact.mockResolvedValue(true)],
    ['límite 0 o sin crédito activo (SKIP)', () => fakes.readHookReadiness.mockResolvedValue({ kind: 'SKIP' })]
  ])('%s → sin fila, ni en la ventana ni al cerrar (no va al reporte)', async (_label, given) => {
    given();
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T12:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, hookRows()]).toStrictEqual([0, []]);
  });
});

describe('una sola vez ENVIADO por crédito', () => {
  it('la subida de la imagen falla → NO_ENVIADO SUBIDA_IMAGEN_FALLO y suelta el "una sola vez" (se reintenta otro día hábil)', async () => {
    const { PilotoError } = await import('../errors/PilotoErrores.js');
    fakes.sendPreparedToMeta.mockRejectedValueOnce(new PilotoError({ pilotoCode: 'SUBIDA_IMAGEN_FALLO' }));
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T09:05:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, hookRows()]).toStrictEqual([1, [['NO_ENVIADO', 'SUBIDA_IMAGEN_FALLO', null, null]]]);
  });

  // E2 R1: la imagen del nivel se borró entre la preparación y el envío → ningún mensaje salió; queda en el reporte con
  // el nivel del cliente y suelta el "una sola vez".
  it('la imagen del nivel 3 desaparece antes de subirla → NO_ENVIADO FALTA_IMAGEN_NIVEL nivel 3, suelto', async () => {
    const { PilotoError } = await import('../errors/PilotoErrores.js');
    fakes.sendPreparedToMeta.mockRejectedValueOnce(new PilotoError({ pilotoCode: 'FALTA_IMAGEN_NIVEL', levelNumber: 3 }));
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(hookRows()).toStrictEqual([['NO_ENVIADO', 'FALTA_IMAGEN_NIVEL', 3, null]]);
  });

  it('timeout en Meta → NO_ENVIADO ENVIO_INCIERTO y conserva el "una sola vez" (nunca se reintenta)', async () => {
    fakes.sendPreparedToMeta.mockRejectedValueOnce(new Error('timeout of 15000ms exceeded'));
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(hookRows()).toStrictEqual([['NO_ENVIADO', 'ENVIO_INCIERTO', null, '000777']]);
  });

  it('el cliente ya tiene 3 plantillas en la hora → PENDIENTE TOPE_PLANTILLAS, sin Meta y sin el "una sola vez"', async () => {
    const { consumeClientTemplate } = await import('../utils/rateLimiter.js');
    vi.setSystemTime(new Date('2026-12-16T08:30:00-06:00'));
    for (let sent = 0; sent < 3; sent += 1) consumeClientTemplate({ waId: HOOK_WAID });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, hookRows()]).toStrictEqual([0, [['PENDIENTE', 'TOPE_PLANTILLAS', null, null]]]);
  });

  it('otra fila (de un día anterior) ya tiene el gancho de ese crédito → el reclamo falla: no sale ni deja fila hoy', async () => {
    givenReminderLogRow({ row: { numeroCredito: '000777', dueDay: '2026-12-11', turn: 'GANCHO_RENOVACION', day: '2026-12-14', status: 'ENVIADO', hookOnceKey: '000777' } });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, reminderLogRows.filter((row) => row.day === TODAY).length]).toStrictEqual([0, 0]);
  });
});
