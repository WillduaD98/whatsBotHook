// El barrido de recordatorios de pago (spec-50 E3 con R1, services/paymentReminderSweep.service.ts) con la bitácora real
// (paymentReminderLog.service sobre helpers/paymentReminderLogStore.ts), los mappers reales y el tope de 3 plantillas
// por hora real (en memoria). Frontera: la preparación del recordatorio y el envío a Meta (dueReminder.service), las
// lecturas de pagos, bloqueos y comprobantes (paymentReminderTargets.service), el calendario (nonWorkingDay.service),
// el arranque guardado (PaymentReminderSettings) y node-cron. Cada caso carga el barrido de nuevo. Hoy es miércoles 16
// de diciembre de 2026 (hora de México). Esperados literales del spec (sección 1 y 2, Bordes 1, 5 y 6, P4 corregido,
// R1 F2 y M1):
// - cada 5 min, sin pasada al arrancar; antes del día de arranque no hace nada;
// - ventanas 9:00–12:00 y 18:00–20:00; al cerrar se anota una vez lo que no salió (FUERA_DE_VENTANA o su motivo);
// - nunca dos veces; ya en Meta, nunca se vuelve a reclamar; el tope por hora deja PENDIENTE / TOPE_PLANTILLAS;
// - sin teléfono o faltan datos → PENDIENTE y al cierre NO_ENVIADO con su motivo; un número bloqueado → sin fila;
// - 18:00 con comprobante de hoy → OMITIDO (o sin fila al cerrar); día inhábil → nada; el calendario se recarga;
// - atraso con un comprobante esperando validación → OMITIDO sin Meta (o sin fila al cerrar) (WD, 2026-12-24).
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DueReminderOutcome, PreparedDueReminder } from '../types/dueReminder.types.js';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import type { PaymentDueInput, StartSweepInput, SweepPassInput } from './helpers/paymentReminderLogTest.types.js';

const fakes = vi.hoisted(() => ({
  activeFrom: '2026-12-01',
  schedule: vi.fn((_expression: string, _task: () => Promise<void>) => ({})),
  loadCalendarOverrides: vi.fn((): Promise<void> => Promise.resolve()),
  readDueReminder: vi.fn((_input: object): Promise<DueReminderOutcome> => Promise.resolve({ kind: 'BLOCKED', code: 'RECORDATORIO_AUN_NO', waId: null })),
  sendPreparedToMeta: vi.fn((_input: object): Promise<void> => Promise.resolve()),
  readUnsettledPayments: vi.fn((_input: object): Promise<CreditPaymentLean[]> => Promise.resolve([])),
  isBlockedContact: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  hasProofToday: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  hasProofInReview: vi.fn((_input: object): Promise<boolean> => Promise.resolve(false)),
  // spec-55 E2: el gancho de renovación va en la mañana; aquí no le toca a nadie (sus casos: paymentReminderSweep.hook.test.ts).
  readHookTargets: vi.fn((_input: object): Promise<[]> => Promise.resolve([])),
  readHookReadiness: vi.fn((_input: object): Promise<{ kind: 'SKIP' }> => Promise.resolve({ kind: 'SKIP' }))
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
  PaymentReminderSettings: { findOneAndUpdate: () => ({ lean: () => Promise.resolve({ key: 'PAYMENT_REMINDERS', activeFrom: fakes.activeFrom }) }) }
}));

import { loggedInfoLines, loggedLinesAt } from './helpers/loggedLines.js';
import { givenReminderLogRow, reminderLogRows, resetReminderLog } from './helpers/paymentReminderLogStore.js';

const WAID = '525512345678';
const AT = new Date('2026-12-16T15:00:00.000Z');
const LATE_FIELDS = { nombre: 'Ana Ruiz', fecha: 'martes 15 de diciembre', monto: '$750', clabe: '012180001234567890', referencia: 'REF-123' };
/** Lo que prepara el núcleo para un atraso de 1 día: el aviso genérico con todos sus datos. */
const PREPARED_LATE: PreparedDueReminder = { kind: 'GENERIC', message: { waId: WAID, kind: 'atraso', fields: LATE_FIELDS, numeroCredito: '000123' } };
const READY_LATE: DueReminderOutcome = { kind: 'READY', prepared: PREPARED_LATE };
/** Lo que prepara el núcleo el día del pago: la plantilla del piloto `due_date_action`. */
const READY_DUE_DAY: DueReminderOutcome = {
  kind: 'READY',
  prepared: { kind: 'PILOTO', message: { waId: WAID, template: { name: 'due_date_action', amount: '$750', dueDate: 'miércoles 16 de diciembre' }, client: { name: 'RUIZ ANA', streak: 4, level: 2, limit: 5000 }, numeroCredito: '000123' } }
};
let sweep: () => Promise<void>;

/** Un pago sin liquidar del crédito 000123 con ese día de pago. */
function paymentDue(input: PaymentDueInput): CreditPaymentLean {
  return {
    _id: new Types.ObjectId(), numeroCredito: '000123', revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 750,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    streakEffects: [], progressBase: null, settledAt: null, updatedAt: AT, ...input.overrides
  };
}

/** Carga el barrido de nuevo con ese día de arranque, lo arranca y guarda la pasada programada. */
async function startSweep(input: StartSweepInput): Promise<void> {
  fakes.activeFrom = input.activeFrom;
  vi.resetModules();
  const { startPaymentReminderSweep } = await import('../services/paymentReminderSweep.service.js');
  await startPaymentReminderSweep();
  const task = fakes.schedule.mock.calls.at(-1)?.[1];
  if (!task) throw new Error('el barrido no se programó');
  sweep = task;
}

/** Una pasada del barrido a esa hora. */
async function passAt(input: SweepPassInput): Promise<void> {
  vi.setSystemTime(new Date(input.at));
  await sweep();
}

/** Las filas como [turno, estado, motivo, datos que faltan]. */
function rows() {
  return reminderLogRows.map((row) => [row.turn, row.status, row.reason, row.missingFields]);
}

beforeEach(async () => {
  systemFlags.resetSystemFlags();
  resetReminderLog();
  for (const fake of Object.values(fakes)) if (typeof fake === 'function') fake.mockClear();
  fakes.readDueReminder.mockReset();
  fakes.readDueReminder.mockResolvedValue(READY_LATE);
  fakes.sendPreparedToMeta.mockReset();
  fakes.sendPreparedToMeta.mockResolvedValue(undefined);
  fakes.readUnsettledPayments.mockResolvedValue([paymentDue({ dueDay: '2026-12-15' })]);
  fakes.isBlockedContact.mockResolvedValue(false);
  fakes.hasProofToday.mockResolvedValue(false);
  fakes.hasProofInReview.mockResolvedValue(false);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-16T08:00:00-06:00'));
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  await startSweep({ activeFrom: '2026-12-01' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// spec-56 E1b-1 ("Bordes de E1" 5, borde 5 de E1b): con la marca de carga de créditos vigente la pasada se salta
// completa (ni calendario, ni lectura, ni envío); vencida (justo ahora), corre normal. Mientras corre, su lector dice true.
describe('la marca de carga de créditos en curso', () => {
  it.each([
    { label: 'vigente → se salta la pasada completa', expiresAt: '2026-12-16T10:10:00-06:00', calls: [0, 0, 0] },
    { label: 'vencida justo ahora → corre normal', expiresAt: '2026-12-16T10:00:00-06:00', calls: [1, 1, 1] }
  ])('$label', async ({ expiresAt, calls }) => {
    systemFlags.givenSystemFlag({ flag: { key: 'CREDITS_UPLOAD', ownerId: 'carga', expiresAt: new Date(expiresAt) } });
    await passAt({ at: '2026-12-16T10:00:00-06:00' });
    expect([fakes.loadCalendarOverrides.mock.calls.length, fakes.readUnsettledPayments.mock.calls.length, fakes.sendPreparedToMeta.mock.calls.length]).toStrictEqual(calls);
  });

  it('isPaymentReminderSweepRunning: true durante la pasada, false al terminar', async () => {
    const { isPaymentReminderSweepRunning } = await import('../services/paymentReminderSweep.service.js');
    const during: boolean[] = [];
    fakes.loadCalendarOverrides.mockImplementationOnce(() => Promise.resolve(void during.push(isPaymentReminderSweepRunning())));
    await passAt({ at: '2026-12-16T10:00:00-06:00' });
    expect([during, isPaymentReminderSweepRunning()]).toStrictEqual([[true], false]);
  });
});

describe('arranque', () => {
  it('se programa cada 5 min, sin pasada al arrancar', () => {
    expect(fakes.schedule.mock.calls.at(-1)?.[0]).toBe('*/5 * * * *');
    expect(fakes.readUnsettledPayments).not.toHaveBeenCalled();
  });

  it('antes del día de arranque (el día del deploy) la pasada no hace nada, ni recarga el calendario', async () => {
    await startSweep({ activeFrom: '2026-12-17' });
    await passAt({ at: '2026-12-16T10:00:00-06:00' });
    expect([fakes.loadCalendarOverrides.mock.calls.length, fakes.readUnsettledPayments.mock.calls.length, reminderLogRows.length]).toStrictEqual([0, 0, 0]);
  });
});

describe('la ventana de la mañana (9:00 a 12:00)', () => {
  it('8:55 → todavía nada; 9:00 → sale el ATRASO_1 y queda ENVIADO; se recarga el calendario en cada pasada', async () => {
    await passAt({ at: '2026-12-16T08:55:00-06:00' });
    expect(fakes.sendPreparedToMeta).not.toHaveBeenCalled();
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta.mock.calls).toStrictEqual([[{ prepared: PREPARED_LATE, sentBy: 'SWEEP' }]]);
    expect(rows()).toStrictEqual([['ATRASO_1', 'ENVIADO', null, []]]);
    expect(reminderLogRows[0]).toMatchObject({ numeroCredito: '000123', dueDay: '2026-12-15', day: '2026-12-16', source: 'AUTOMATICO' });
    expect(fakes.loadCalendarOverrides).toHaveBeenCalledTimes(2);
    expect(loggedInfoLines()).toEqual(expect.arrayContaining([expect.objectContaining({ message: 'payment_reminders_sweep', window: 'MANANA', sent: 1, pending: 0, omitted: 0, failed: 0 })]));
  });

  it('nunca dos veces: otra pasada en la misma ventana no lo vuelve a mandar', async () => {
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T09:05:00-06:00' });
    expect(fakes.sendPreparedToMeta).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: 'Meta lo rechaza', reason: 'META_RECHAZO' },
    { label: 'timeout', reason: 'ENVIO_INCIERTO' }
  ])('$label: ya en Meta y falla ($reason) → NO_ENVIADO y la pasada siguiente no lo reclama', async ({ label, reason }) => {
    // El error sale de los módulos recién cargados (el barrido se carga de nuevo en cada caso).
    const { MetaSendError } = await import('../errors/MetaErrores.js');
    const error = label === 'timeout' ? new Error('timeout of 15000ms exceeded') : new MetaSendError({ metaCode: 131026, metaTitle: 'Message undeliverable' });
    fakes.sendPreparedToMeta.mockRejectedValueOnce(error);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T09:05:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, rows()]).toStrictEqual([1, [['ATRASO_1', 'NO_ENVIADO', reason, []]]]);
  });

  it('el cliente ya tiene 3 plantillas en la hora → PENDIENTE / TOPE_PLANTILLAS sin llegar a Meta; al cerrar (12:00) → NO_ENVIADO con ese motivo', async () => {
    const { consumeClientTemplate } = await import('../utils/rateLimiter.js');
    // 3 plantillas a las 8:30 (dentro de la hora de las 9:00).
    vi.setSystemTime(new Date('2026-12-16T08:30:00-06:00'));
    for (let sent = 0; sent < 3; sent += 1) consumeClientTemplate({ waId: WAID });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, rows()]).toStrictEqual([0, [['ATRASO_1', 'PENDIENTE', 'TOPE_PLANTILLAS', []]]]);
    await passAt({ at: '2026-12-16T12:00:00-06:00' });
    expect(rows()).toStrictEqual([['ATRASO_1', 'NO_ENVIADO', 'TOPE_PLANTILLAS', []]]);
  });

  it.each([
    { label: 'sin teléfono', outcome: { kind: 'BLOCKED', code: 'SIN_TELEFONO', waId: null }, reason: 'SIN_TELEFONO', missing: [] },
    { label: 'sin perfil del piloto', outcome: { kind: 'BLOCKED', code: 'SIN_DATOS_PILOTO', waId: WAID }, reason: 'FALTAN_DATOS', missing: ['racha'] },
    {
      label: 'el aviso genérico sin CLABE ni referencia', reason: 'FALTAN_DATOS', missing: ['clabe', 'referencia'],
      outcome: { kind: 'READY', prepared: { kind: 'GENERIC', message: { waId: WAID, kind: 'atraso', fields: { ...LATE_FIELDS, clabe: '', referencia: '' }, numeroCredito: '000123' } } }
    }
  ] as const)('$label → PENDIENTE con su motivo (se reintenta); al cerrar → NO_ENVIADO con su motivo', async ({ outcome, reason, missing }) => {
    fakes.readDueReminder.mockResolvedValue(outcome);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(rows()).toStrictEqual([['ATRASO_1', 'PENDIENTE', reason, missing]]);
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, rows()]).toStrictEqual([0, [['ATRASO_1', 'NO_ENVIADO', reason, missing]]]);
  });

  it.each([
    { label: 'listo', outcome: READY_LATE },
    { label: 'con datos faltantes', outcome: { kind: 'BLOCKED', code: 'SIN_DATOS_PILOTO', waId: WAID } }
  ] as const)('número bloqueado ($label) → sin fila, ni en la ventana ni al cerrar (no va al reporte)', async ({ outcome }) => {
    fakes.readDueReminder.mockResolvedValue(outcome);
    fakes.isBlockedContact.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, reminderLogRows.length]).toStrictEqual([0, 0]);
  });

  it.each([
    { label: 'aún no toca', outcome: { kind: 'BLOCKED', code: 'RECORDATORIO_AUN_NO', waId: WAID } },
    { label: 'liquidado', outcome: { kind: 'BLOCKED', code: 'CREDITO_LIQUIDADO', waId: WAID } },
    { label: 'el pago cambió', outcome: { kind: 'BLOCKED', code: 'PAGO_YA_CAMBIO', waId: WAID } }
  ] as const)('$label → nada, ni al cerrar', async ({ outcome }) => {
    fakes.readDueReminder.mockResolvedValue(outcome);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect(reminderLogRows).toStrictEqual([]);
  });

  it('sin monto por cobrar (actualizado a 0) → nada, ni al cerrar', async () => {
    fakes.readUnsettledPayments.mockResolvedValue([paymentDue({ dueDay: '2026-12-15', overrides: { currentAmount: 0 } })]);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect(reminderLogRows).toStrictEqual([]);
  });
});

describe('el cierre de la ventana', () => {
  it('server caído toda la mañana: a las 12:05 → NO_ENVIADO / FUERA_DE_VENTANA, una sola vez (12:10 no duplica)', async () => {
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    await passAt({ at: '2026-12-16T12:10:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, rows()]).toStrictEqual([0, [['ATRASO_1', 'NO_ENVIADO', 'FUERA_DE_VENTANA', []]]]);
    expect(store.fakePaymentReminderLogModule.PaymentReminderLog.create).toHaveBeenCalledTimes(1);
  });
});

describe('la tarde del día de pago (18:00 a 20:00)', () => {
  beforeEach(() => {
    fakes.readUnsettledPayments.mockResolvedValue([paymentDue({ dueDay: '2026-12-16' })]);
    fakes.readDueReminder.mockResolvedValue(READY_DUE_DAY);
  });

  // A las 18:00 también se cierra la mañana: su DIA_MANANA (no atendido en este caso) queda aparte.
  it('sin comprobante de hoy → a las 18:00 sale DIA_TARDE', async () => {
    await passAt({ at: '2026-12-16T18:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).toHaveBeenCalledTimes(1);
    expect(rows().filter(([turn]) => turn === 'DIA_TARDE')).toStrictEqual([['DIA_TARDE', 'ENVIADO', null, []]]);
  });

  it('con comprobante de hoy → OMITIDO, sin Meta (no va al reporte)', async () => {
    fakes.hasProofToday.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T18:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).not.toHaveBeenCalled();
    expect(rows().filter(([turn]) => turn === 'DIA_TARDE')).toStrictEqual([['DIA_TARDE', 'OMITIDO', null, []]]);
  });

  it('server caído toda la tarde: al cerrar (20:05) con comprobante de hoy → sin fila; sin comprobante → FUERA_DE_VENTANA', async () => {
    fakes.hasProofToday.mockResolvedValueOnce(true);
    await passAt({ at: '2026-12-16T20:05:00-06:00' });
    expect(reminderLogRows.filter((row) => row.turn === 'DIA_TARDE')).toStrictEqual([]);
    await startSweep({ activeFrom: '2026-12-01' });
    await passAt({ at: '2026-12-16T20:05:00-06:00' });
    expect(rows().filter(([turn]) => turn === 'DIA_TARDE')).toStrictEqual([['DIA_TARDE', 'NO_ENVIADO', 'FUERA_DE_VENTANA', []]]);
  });
});

// WD, 2026-12-24: quien ya mandó su comprobante y espera que el equipo lo valide no recibe "atrasado". Hoy (miércoles
// 16) le toca el ATRASO_1 al pago del martes 15. Un comprobante en revisión no cancela los turnos del día del pago.
describe('atraso con un comprobante esperando validación', () => {
  it('9:00 con comprobante en revisión → ATRASO_1 OMITIDO, sin Meta; se pregunta por ese crédito y ese teléfono', async () => {
    fakes.hasProofInReview.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).not.toHaveBeenCalled();
    expect(rows()).toStrictEqual([['ATRASO_1', 'OMITIDO', null, []]]);
    expect(fakes.hasProofInReview.mock.calls).toStrictEqual([[{ numeroCredito: '000123', waId: WAID }]]);
    expect(fakes.hasProofToday).not.toHaveBeenCalled();
  });

  it('sin comprobante en revisión (rechazado, descartado o ninguno) → ATRASO_1 sale y queda ENVIADO', async () => {
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).toHaveBeenCalledTimes(1);
    expect(rows()).toStrictEqual([['ATRASO_1', 'ENVIADO', null, []]]);
  });

  it('moroso (3 días hábiles o más) con comprobante en revisión → MOROSO OMITIDO, sin Meta', async () => {
    fakes.readUnsettledPayments.mockResolvedValue([paymentDue({ dueDay: '2026-12-10' })]);
    fakes.hasProofInReview.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).not.toHaveBeenCalled();
    expect(rows()).toStrictEqual([['MOROSO', 'OMITIDO', null, []]]);
  });

  it('server caído toda la mañana: al cerrar (12:05) con comprobante en revisión → sin fila', async () => {
    fakes.hasProofInReview.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T12:05:00-06:00' });
    expect(reminderLogRows).toStrictEqual([]);
  });

  it('el día del pago (9:00) un comprobante en revisión no cancela DIA_MANANA: sale', async () => {
    fakes.readUnsettledPayments.mockResolvedValue([paymentDue({ dueDay: '2026-12-16' })]);
    fakes.readDueReminder.mockResolvedValue(READY_DUE_DAY);
    fakes.hasProofInReview.mockResolvedValue(true);
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect(fakes.sendPreparedToMeta).toHaveBeenCalledTimes(1);
    expect(rows()).toStrictEqual([['DIA_MANANA', 'ENVIADO', null, []]]);
    expect(fakes.hasProofInReview).not.toHaveBeenCalled();
  });
});

describe('días inhábiles, lo atorado y las fallas', () => {
  it('sábado 19 → nada (solo recarga el calendario y vence lo atorado)', async () => {
    await passAt({ at: '2026-12-19T10:00:00-06:00' });
    expect([fakes.loadCalendarOverrides.mock.calls.length, fakes.readUnsettledPayments.mock.calls.length, reminderLogRows.length]).toStrictEqual([1, 0, 0]);
  });

  it('una fila ENVIANDO de hace 11 min → NO_ENVIADO / ENVIO_INCIERTO (nunca se reenvía sola)', async () => {
    givenReminderLogRow({ row: { numeroCredito: '000123', dueDay: '2026-12-15', turn: 'ATRASO_1', day: '2026-12-16', status: 'ENVIANDO', claimedAt: new Date('2026-12-16T08:49:00-06:00') } });
    await passAt({ at: '2026-12-16T09:00:00-06:00' });
    expect([fakes.sendPreparedToMeta.mock.calls.length, rows()]).toStrictEqual([0, [['ATRASO_1', 'NO_ENVIADO', 'ENVIO_INCIERTO', []]]]);
  });

  it('la BD falla en una pasada → error en el log sin el teléfono; no truena', async () => {
    fakes.readUnsettledPayments.mockRejectedValueOnce(new Error(`Mongo caído ${WAID}`));
    await expect(passAt({ at: '2026-12-16T09:00:00-06:00' })).resolves.toBeUndefined();
    expect(loggedLinesAt({ level: 'error' })).toMatchObject([{ module: 'payment-reminder-sweep', message: 'Falló el barrido de recordatorios de pago' }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'error' }))).not.toMatch(/5512345678/);
  });
});
