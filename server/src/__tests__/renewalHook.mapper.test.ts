// Piezas puras del gancho de renovación (spec-55 E2), sin BD. Esperados literales del spec:
// - Disparo ("Bordes de E2" 3 y WD): basta una de dos condiciones: le falta 1 pago, o su saldo es ≤ una cuota (la
//   programada, `originalAmount`); sin avance, con 0 restantes o liquidado → no. "Con acuerdo" no lo recibe (WD (2)).
// - A quién le toca hoy ("Inventario de E2" y reglas aprobadas por WD (5)): crédito activo; ningún crédito de su teléfono
//   atrasado; no lo tiene ya (una sola vez ENVIADO), salvo que su fila sea de hoy; uno por teléfono por día (los demás,
//   el siguiente día hábil). La clave de su fila: { numeroCredito, dueDay, GANCHO_RENOVACION, hoy }.
// - Gancho manual (WD (3)): sin gancho apartado → se reclama; mandándose → 409 "se está mandando"; ya enviado (o
//   incierto) → se reenvía sin fila.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { manualHookActionOf, renewalHookDuePayments, selectHookTargets } from '../mappers/paymentReminderTurn.mapper.js';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import type { RenewalHookPaymentsInput, RenewalHookTargetsInput } from '../types/paymentReminderLog.types.js';
import type { HookPaymentInput } from './helpers/renewalHookTest.types.js';

const TODAY = '2026-12-16';
/** La carga del CSV con el avance: antes de cualquier pago aplicado. */
const LOADED_AT = new Date('2026-12-01T12:00:00.000Z');
const LAST_PAYMENT = { totalPayments: 10, paymentsMade: 9, balance: 900 };

/** El pago vigente de un crédito (cuota programada 900, vence el viernes 18) con su avance del CSV. */
function hookPayment(input: HookPaymentInput): CreditPaymentLean {
  return {
    _id: new Types.ObjectId(), numeroCredito: input.numeroCredito, revision: 0, scheduledDay: '2026-12-18', dueDay: '2026-12-18', originalAmount: 900,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    streakEffects: [], progressBase: input.progress ? { ...input.progress, loadedAt: LOADED_AT } : null, settledAt: null,
    updatedAt: LOADED_AT, ...input.overrides
  };
}

/** Los números de crédito de los pagos que disparan el gancho. */
function dueCredits(input: RenewalHookPaymentsInput): string[] {
  return renewalHookDuePayments(input).map((payment) => payment.numeroCredito);
}

describe('renewalHookDuePayments · el disparo', () => {
  it.each([
    ['le falta 1 pago (10 de 10, hecho 9)', LAST_PAYMENT, true],
    ['le falta 1 pago y no trae saldo', { totalPayments: 10, paymentsMade: 9, balance: null }, true],
    ['faltan 2 y el saldo es igual a la cuota (900)', { totalPayments: 10, paymentsMade: 8, balance: 900 }, true],
    ['faltan 2 y el saldo es menor que la cuota', { totalPayments: 10, paymentsMade: 8, balance: 500 }, true],
    ['faltan 2 y el saldo pasa la cuota por un centavo', { totalPayments: 10, paymentsMade: 8, balance: 900.01 }, false],
    ['faltan 2 y no trae saldo', { totalPayments: 10, paymentsMade: 8, balance: null }, false],
    ['0 restantes', { totalPayments: 10, paymentsMade: 10, balance: 0 }, false],
    ['sin avance cargado', null, false]
  ])('%s → %j', (_label, progress, due) => {
    expect(dueCredits({ payments: [hookPayment({ numeroCredito: '000777', progress })] })).toStrictEqual(due ? ['000777'] : []);
  });

  it('liquidado → no', () => {
    expect(dueCredits({ payments: [hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT, overrides: { settledAt: new Date('2026-12-15T18:00:00.000Z') } })] })).toStrictEqual([]);
  });

  it('"Con acuerdo" → no (WD)', () => {
    const reminderPrefs = { withAgreement: { by: 'ana', at: LOADED_AT }, benefit: 'diferentes plazos en tu próximo crédito' } as const;
    expect(dueCredits({ payments: [hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT, overrides: { reminderPrefs } })] })).toStrictEqual([]);
  });
});

describe('selectHookTargets · a quién le toca hoy', () => {
  const ANA = '525511110000';
  const LUIS = '525522220000';
  const base = { onceCredits: new Set<string>(), lateWaIds: new Set<string>(), rows: [], today: TODAY };

  /** Los créditos elegidos. */
  function chosen(input: RenewalHookTargetsInput): string[] {
    return selectHookTargets(input).map((target) => target.key.numeroCredito);
  }

  it('le toca → su clave: el crédito, su pago, GANCHO_RENOVACION y hoy', () => {
    const payment = hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT });
    expect(selectHookTargets({ ...base, payments: [payment], waIdByCredit: new Map([['000777', ANA]]) })).toStrictEqual([
      { key: { numeroCredito: '000777', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION', day: TODAY }, payment }
    ]);
  });

  it('crédito inactivo (no está entre los activos) → no', () => {
    expect(chosen({ ...base, payments: [hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT })], waIdByCredit: new Map() })).toStrictEqual([]);
  });

  it('su teléfono tiene algo atrasado (en cualquier crédito) → no', () => {
    const payments = [hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT })];
    expect(chosen({ ...base, payments, waIdByCredit: new Map([['000777', ANA]]), lateWaIds: new Set([ANA]) })).toStrictEqual([]);
  });

  it('ya tiene su gancho (de otro día) → no; si su fila es de hoy → sí (se sigue atendiendo hoy)', () => {
    const payments = [hookPayment({ numeroCredito: '000777', progress: LAST_PAYMENT })];
    const pass = { ...base, payments, waIdByCredit: new Map([['000777', ANA]]), onceCredits: new Set(['000777']) };
    expect(chosen(pass)).toStrictEqual([]);
    const todayRow = { numeroCredito: '000777', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION' as const, day: TODAY, status: 'ENVIANDO' as const };
    expect(chosen({ ...pass, rows: [todayRow] })).toStrictEqual(['000777']);
  });

  it('uno por teléfono por día: dos créditos de Ana → el de número menor; Luis aparte', () => {
    const payments = ['000900', '000777', '000500'].map((numeroCredito) => hookPayment({ numeroCredito, progress: LAST_PAYMENT }));
    const waIdByCredit = new Map([['000900', ANA], ['000777', ANA], ['000500', LUIS]]);
    expect(chosen({ ...base, payments, waIdByCredit }).sort()).toStrictEqual(['000500', '000777']);
  });

  it('dos créditos del mismo teléfono y uno ya tiene fila hoy → ese (aunque su número sea mayor)', () => {
    const payments = ['000900', '000777'].map((numeroCredito) => hookPayment({ numeroCredito, progress: LAST_PAYMENT }));
    const rows = [{ numeroCredito: '000900', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION' as const, day: TODAY, status: 'PENDIENTE' as const }];
    expect(chosen({ ...base, payments, waIdByCredit: new Map([['000900', ANA], ['000777', ANA]]), rows })).toStrictEqual(['000900']);
  });

  it('sin teléfono → va solo (al cerrar queda "sin teléfono")', () => {
    const payments = ['000777', '000778'].map((numeroCredito) => hookPayment({ numeroCredito, progress: LAST_PAYMENT }));
    expect(chosen({ ...base, payments, waIdByCredit: new Map([['000777', null], ['000778', null]]) }).sort()).toStrictEqual(['000777', '000778']);
  });

  it('no lo dispara → no', () => {
    const payments = [hookPayment({ numeroCredito: '000777', progress: { totalPayments: 10, paymentsMade: 5, balance: 4500 } })];
    expect(chosen({ ...base, payments, waIdByCredit: new Map([['000777', ANA]]) })).toStrictEqual([]);
  });
});

describe('manualHookActionOf · el gancho manual', () => {
  it.each([
    [null, { kind: 'CLAIM' }],
    ['ENVIANDO', { kind: 'BLOCKED', code: 'RECORDATORIO_SALIENDO' }],
    ['ENVIADO', { kind: 'RESEND' }],
    ['NO_ENVIADO', { kind: 'RESEND' }]
  ] as const)('gancho apartado %j → %j', (onceStatus, action) => {
    expect(manualHookActionOf({ onceStatus })).toStrictEqual(action);
  });
});
