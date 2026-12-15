// Piezas puras de la bitácora de recordatorios de pago (spec-50 E3, mappers/paymentReminderLog.mapper.ts). Esperados
// literales del spec (sección 2 y 4, Bordes 6):
// - en la ventana abierta se atiende lo que no tiene fila o la tiene PENDIENTE; lo reclamado o final ya no se toca;
// - al cerrar, se anotan los pagos que no tienen ninguna fila;
// - el día del reporte: el que pide el panel ("YYYY-MM-DD" que exista) o hoy; otra llave → 400;
// - "Recordatorios no enviados": en el orden de los turnos y luego por crédito, con la hora en ISO.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { openTargets, sweepCountsOf, targetsWithoutRow, toNotSentDay, toNotSentListDto } from '../mappers/paymentReminderLog.mapper.js';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import type { PaymentReminderLogLean, PaymentReminderTurn, ReminderTarget } from '../types/paymentReminderLog.types.js';
import type { NotSentRowInput } from './helpers/paymentReminderLogTest.types.js';

const TODAY = '2026-12-16';
const INVALID = expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS' });
const PAYMENT: CreditPaymentLean = {
  _id: new Types.ObjectId(), numeroCredito: '000123', revision: 0, scheduledDay: '2026-12-16', dueDay: '2026-12-16', originalAmount: 750,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
  streakEffects: [], progressBase: null, settledAt: null, updatedAt: new Date('2026-12-16T15:00:00.000Z')
};
const TARGET_A: ReminderTarget = { key: { numeroCredito: '000123', dueDay: '2026-12-16', turn: 'DIA_MANANA', day: TODAY }, payment: PAYMENT };
const TARGET_B: ReminderTarget = { key: { numeroCredito: '000456', dueDay: '2026-12-15', turn: 'ATRASO_1', day: TODAY }, payment: PAYMENT };
const TARGET_C: ReminderTarget = { key: { numeroCredito: '000789', dueDay: '2026-12-11', turn: 'MOROSO', day: TODAY }, payment: PAYMENT };

describe('qué se atiende en la ventana y qué se anota al cerrarla', () => {
  const rows = [
    { ...TARGET_A.key, status: 'PENDIENTE' },
    { ...TARGET_B.key, status: 'ENVIANDO' }
  ] as const;

  it('ventana abierta: sin fila (C) o PENDIENTE (A); la reclamada (B) no', () => {
    expect(openTargets({ targets: [TARGET_A, TARGET_B, TARGET_C], rows })).toStrictEqual([TARGET_A, TARGET_C]);
  });

  it.each(['ENVIADO', 'NO_ENVIADO', 'OMITIDO'] as const)('una fila %s (final) tampoco', (status) => {
    expect(openTargets({ targets: [TARGET_A], rows: [{ ...TARGET_A.key, status }] })).toStrictEqual([]);
  });

  it('al cerrar: solo los que no tienen ninguna fila (C)', () => {
    expect(targetsWithoutRow({ targets: [TARGET_A, TARGET_B, TARGET_C], rows })).toStrictEqual([TARGET_C]);
  });

  it('el mismo crédito con otro pago u otro turno es otra fila', () => {
    const turn: PaymentReminderTurn = 'DIA_TARDE';
    const otherTurn = { ...TARGET_A, key: { ...TARGET_A.key, turn } };
    expect(openTargets({ targets: [otherTurn], rows: [{ ...TARGET_A.key, status: 'ENVIADO' }] })).toStrictEqual([otherTurn]);
  });
});

describe('los conteos de una pasada', () => {
  it('cuenta enviados, pendientes, omitidos y fallidos; los saltados no', () => {
    expect(sweepCountsOf({ results: ['SENT', 'SENT', 'PENDING', 'OMITTED', 'FAILED', 'SKIPPED', 'SKIPPED'] })).toStrictEqual({ sent: 2, pending: 1, omitted: 1, failed: 1 });
  });
});

describe('el día del reporte', () => {
  it.each([
    { label: 'sin día → hoy', query: {}, day: TODAY },
    { label: 'un día que existe', query: { day: '2026-12-15' }, day: '2026-12-15' }
  ])('$label', ({ query, day }) => {
    expect(toNotSentDay({ query, today: TODAY })).toBe(day);
  });

  it.each([
    { label: 'una llave de más', query: { day: '2026-12-15', x: '1' } },
    { label: 'mal escrito', query: { day: '15/12/2026' } },
    { label: 'un día que no existe', query: { day: '2026-02-30' } }
  ])('$label → 400', ({ query }) => {
    expect(() => toNotSentDay({ query, today: TODAY })).toThrow(INVALID);
  });
});

describe('"Recordatorios no enviados" del día', () => {
  /** Una fila final no enviada de ese crédito y turno, con su motivo. */
  function notSentRow(input: NotSentRowInput): PaymentReminderLogLean {
    const { numeroCredito, turn, reason } = input;
    return {
    _id: new Types.ObjectId(), numeroCredito, dueDay: '2026-12-16', turn, day: TODAY, status: 'NO_ENVIADO', reason,
    missingFields: reason === 'FALTAN_DATOS' ? ['clabe', 'referencia'] : [], metaReason: reason === 'META_RECHAZO' ? '131026: Message undeliverable' : null,
    source: 'AUTOMATICO', claimedAt: null, createdAt: new Date('2026-12-16T15:00:00.000Z'), updatedAt: new Date('2026-12-16T18:00:00.000Z')
    };
  }

  // spec-55 E2 (cambio declarado): cada renglón lleva `level` (el nivel sin imagen, o null).
  it('en el orden de los turnos y luego por crédito; con los datos que faltan, el motivo de Meta y la hora ISO', () => {
    const rows = [notSentRow({ numeroCredito: '000900', turn: 'MOROSO', reason: 'SIN_TELEFONO' }), notSentRow({ numeroCredito: '000456', turn: 'DIA_TARDE', reason: 'FUERA_DE_VENTANA' }), notSentRow({ numeroCredito: '000123', turn: 'ANTES_2', reason: 'FALTAN_DATOS' }), notSentRow({ numeroCredito: '000100', turn: 'MOROSO', reason: 'META_RECHAZO' })];
    expect(toNotSentListDto({ day: TODAY, rows })).toStrictEqual({
      day: TODAY,
      items: [
        { numeroCredito: '000123', turn: 'ANTES_2', reason: 'FALTAN_DATOS', missingFields: ['clabe', 'referencia'], metaReason: null, level: null, at: '2026-12-16T18:00:00.000Z' },
        { numeroCredito: '000456', turn: 'DIA_TARDE', reason: 'FUERA_DE_VENTANA', missingFields: [], metaReason: null, level: null, at: '2026-12-16T18:00:00.000Z' },
        { numeroCredito: '000100', turn: 'MOROSO', reason: 'META_RECHAZO', missingFields: [], metaReason: '131026: Message undeliverable', level: null, at: '2026-12-16T18:00:00.000Z' },
        { numeroCredito: '000900', turn: 'MOROSO', reason: 'SIN_TELEFONO', missingFields: [], metaReason: null, level: null, at: '2026-12-16T18:00:00.000Z' }
      ]
    });
  });

  // spec-55 E2 (WD): el gancho sin la imagen del nivel va al reporte con su nivel ("Falta la imagen del nivel 3"), después
  // de los turnos de pago.
  it('gancho sin la imagen del nivel 3 → al final, con reason FALTA_IMAGEN_NIVEL y level 3', () => {
    const rows = [{ ...notSentRow({ numeroCredito: '000777', turn: 'GANCHO_RENOVACION', reason: 'FALTA_IMAGEN_NIVEL' }), level: 3 }, notSentRow({ numeroCredito: '000900', turn: 'MOROSO', reason: 'SIN_TELEFONO' })];
    expect(toNotSentListDto({ day: TODAY, rows }).items.map((item) => [item.turn, item.reason, item.level])).toStrictEqual([
      ['MOROSO', 'SIN_TELEFONO', null],
      ['GANCHO_RENOVACION', 'FALTA_IMAGEN_NIVEL', 3]
    ]);
  });
});
