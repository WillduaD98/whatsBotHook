// Transiciones puras de la cartera de un crédito (mappers/creditPayment.mapper.ts, spec-18 B1), sin BD. Esperados:
// - Regla 2 y "Respuestas" (regla 2): al cumplirse un pago, el siguiente es la fecha normal + 7 con el mismo monto
//   ORIGINAL (con festivos). Regla 6 y "Respuestas" (regla 6): los pagos del mismo ciclo se suman; se cumple cuando lo
//   aplicado alcanza lo que toca (el actualizado, si existe); mientras, "Pendiente: $X".
// - Regla 5: "Actualizar monto" guarda quién, cuándo, de y a; quita el aviso por hoy (hora de México).
// - Regla 1 e "Inventario B1" (1): el CSV manda. Misma fecha → se conservan los aplicados, se pisa el original y el
//   actualizado vuelve a null (si ya queda cubierto, se cierra). Otra fecha → el pago abierto pasa al historial con
//   `closedBy: CSV` y se abre uno nuevo con la fecha del CSV tal cual. El faltante se quita con el siguiente CSV.
// - "Aprobación" y decisión 3: un validado que se rechaza se resta; si su pago ya se cerró, se resta del historial sin
//   reabrir ni mover fechas y queda un faltante; "Pago físico" lo cubre primero.
// - "Aprobación": el comprobante se aplica al crédito ligado por su número o por el del teléfono (spec-16).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import {
  applyCsvPayment,
  applyPayment,
  linkedCreditNumbers,
  proofPaymentDay,
  removeProofPayment,
  reviewProofPayment,
  toDuePaymentDto,
  updateAmount
} from '../mappers/creditPayment.mapper.js';
import { amountDueOf, pendingOf } from '../mappers/creditPaymentAmount.mapper.js';

const NOW = new Date('2026-12-08T18:00:00.000Z');
// spec-33: cada pago abierto empieza sin efectos en la racha (openCycle los deja en []).
// spec-42: sin avance cargado (progressBase) ni liquidado (settledAt).
const EMPTY = {
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [],
  progressBase: null, settledAt: null
};
/** El pago que toca: lunes 07/12/2026, $750, sin nada aplicado. */
const STATE = { ...EMPTY, scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750 };
const PROOF = { kind: 'PROOF' as const, proofId: 'p1', amount: 300, paidOn: '2026-12-07', onTime: true, by: 'ana', at: NOW };
const PHYSICAL = { ...PROOF, kind: 'PHYSICAL' as const, proofId: null };

describe('amountDueOf / pendingOf / toDuePaymentDto', () => {
  it('lo que toca es el actualizado si existe; lo pendiente nunca es negativo', () => {
    expect([amountDueOf({ cycle: STATE }), amountDueOf({ cycle: { ...STATE, currentAmount: 900 } })]).toStrictEqual([750, 900]);
    expect([pendingOf({ cycle: { ...STATE, appliedTotal: 300 } }), pendingOf({ cycle: { ...STATE, appliedTotal: 800 } })]).toStrictEqual([450, 0]);
  });

  it('la línea de contexto al validar: día, lo que toca y lo pendiente', () => {
    const payment = { ...STATE, currentAmount: 900, appliedTotal: 100, _id: new Types.ObjectId(), numeroCredito: '000123', revision: 3, updatedAt: NOW };
    expect(toDuePaymentDto({ payment })).toStrictEqual({ dueDay: '2026-12-07', amountDue: 900, pending: 800 });
  });
});

describe('applyPayment', () => {
  it('pago parcial → se suma y el pago sigue abierto (pendiente 450)', () => {
    const next = applyPayment({ state: STATE, application: PROOF, now: NOW });
    expect([next.dueDay, next.appliedTotal, next.applications, pendingOf({ cycle: next })]).toStrictEqual(['2026-12-07', 300, [PROOF], 450]);
  });

  it('lo aplicado alcanza → se cierra (PAYMENT) y se abre el siguiente +7 con el monto original', () => {
    const partial = applyPayment({ state: { ...STATE, currentAmount: 800 }, application: PROOF, now: NOW });
    const next = applyPayment({ state: partial, application: { ...PROOF, proofId: 'p2', amount: 500 }, now: NOW });
    expect(next).toStrictEqual({
      ...EMPTY, scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750,
      history: [{
        dueDay: '2026-12-07', originalAmount: 750, currentAmount: 800, appliedTotal: 800,
        applications: [PROOF, { ...PROOF, proofId: 'p2', amount: 500 }], amountChanges: [], closedAt: NOW, closedBy: 'PAYMENT',
        // spec-33: lo cubrió a tiempo (pagado el 07/12, le tocaba el 07/12) → +1, pendiente de aplicar al perfil.
        streakEffects: [{ key: '2026-12-07:2026-12-08T18:00:00.000Z', change: 'INCREMENT', appliedAt: null }]
      }]
    });
  });

  it('el siguiente cae en festivo: se cubre el del 09/11/2026 → toca el mar 17/11 (normal lun 16/11)', () => {
    const next = applyPayment({ state: { ...STATE, scheduledDay: '2026-11-09', dueDay: '2026-11-09' }, application: { ...PROOF, amount: 750 }, now: NOW });
    expect([next.scheduledDay, next.dueDay]).toStrictEqual(['2026-11-16', '2026-11-17']);
  });

  it('"Pago físico" con faltante de un pago cerrado → primero cubre el faltante; el resto va al pago que toca', () => {
    const closed = { dueDay: '2026-11-30', originalAmount: 750, currentAmount: null, appliedTotal: 450, applications: [], amountChanges: [], closedAt: NOW, closedBy: 'PAYMENT' as const };
    const state = { ...STATE, history: [closed], shortfall: { dueDay: '2026-11-30', amount: 300 } };
    const next = applyPayment({ state, application: { ...PHYSICAL, amount: 500 }, now: NOW });
    expect([next.shortfall, next.history[0]?.appliedTotal, next.history[0]?.applications, next.appliedTotal, next.applications])
      .toStrictEqual([null, 750, [{ ...PHYSICAL, amount: 300 }], 200, [{ ...PHYSICAL, amount: 200 }]]);
  });

  it('un comprobante NO cubre el faltante: va directo al pago que toca', () => {
    const state = { ...STATE, shortfall: { dueDay: '2026-11-30', amount: 300 } };
    const next = applyPayment({ state, application: PROOF, now: NOW });
    expect([next.shortfall, next.appliedTotal]).toStrictEqual([{ dueDay: '2026-11-30', amount: 300 }, 300]);
  });
});

describe('applyCsvPayment · el CSV manda', () => {
  const PAYMENT = { dueDay: '2026-12-07', amount: 800 };

  it('sin cartera → se abre con la fecha y el monto del CSV', () => {
    expect(applyCsvPayment({ state: null, payment: PAYMENT, now: NOW })).toStrictEqual({ ...EMPTY, scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 800 });
  });

  it('misma fecha → conserva lo aplicado, pisa el original, el actualizado vuelve a null y quita el faltante', () => {
    const state = { ...STATE, currentAmount: 900, amountUpdatedDay: '2026-12-08', appliedTotal: 300, applications: [PROOF], shortfall: { dueDay: '2026-11-30', amount: 100 } };
    expect(applyCsvPayment({ state, payment: PAYMENT, now: NOW })).toStrictEqual({
      ...state, originalAmount: 800, currentAmount: null, amountUpdatedDay: null, shortfall: null
    });
  });

  it('misma fecha y ya cubierto con lo aplicado → se cierra en la misma escritura', () => {
    const state = { ...STATE, appliedTotal: 800, applications: [{ ...PROOF, amount: 800 }] };
    const next = applyCsvPayment({ state, payment: { dueDay: '2026-12-07', amount: 600 }, now: NOW });
    expect([next.dueDay, next.history[0]?.closedBy]).toStrictEqual(['2026-12-14', 'PAYMENT']);
  });

  it('otra fecha → el abierto pasa al historial (CSV) y se abre el del CSV tal cual (aunque sea festivo)', () => {
    const state = { ...STATE, appliedTotal: 300, applications: [PROOF], shortfall: { dueDay: '2026-11-30', amount: 100 } };
    const next = applyCsvPayment({ state, payment: { dueDay: '2026-11-16', amount: 800 }, now: NOW });
    expect(next).toStrictEqual({
      ...EMPTY, scheduledDay: '2026-11-16', dueDay: '2026-11-16', originalAmount: 800,
      history: [{ dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, appliedTotal: 300, applications: [PROOF], amountChanges: [], closedAt: NOW, closedBy: 'CSV', streakEffects: [] }]
    });
  });
});

describe('updateAmount · "Actualizar monto"', () => {
  it('el monto nuevo toca; historial con quién, cuándo, de y a; el aviso se quita por hoy (México)', () => {
    const late = { ...STATE, currentAmount: 800 };
    expect(updateAmount({ state: late, amount: 850, by: 'ana', now: new Date('2026-12-09T05:30:00.000Z') })).toStrictEqual({
      ...late, currentAmount: 850, amountUpdatedDay: '2026-12-08', amountChanges: [{ by: 'ana', at: new Date('2026-12-09T05:30:00.000Z'), from: 800, to: 850 }]
    });
  });

  it('con lo ya aplicado alcanza el monto nuevo → se cierra', () => {
    const next = updateAmount({ state: { ...STATE, appliedTotal: 700, applications: [{ ...PROOF, amount: 700 }] }, amount: 700, by: 'ana', now: NOW });
    expect([next.dueDay, next.history[0]?.currentAmount]).toStrictEqual(['2026-12-14', 700]);
  });
});

describe('removeProofPayment · un validado que se rechaza', () => {
  it('en el pago que toca → se resta ahí', () => {
    const state = { ...STATE, appliedTotal: 500, applications: [PROOF, { ...PROOF, proofId: 'p2', amount: 200 }] };
    const next = removeProofPayment({ state, proofId: 'p1', now: NOW });
    expect([next?.appliedTotal, next?.applications, next?.shortfall]).toStrictEqual([200, [{ ...PROOF, proofId: 'p2', amount: 200 }], null]);
  });

  it('su pago ya se cerró y avanzó → se resta del historial, sin reabrir ni mover fechas; queda el faltante', () => {
    const closed = { dueDay: '2026-11-30', originalAmount: 750, currentAmount: null, appliedTotal: 750, applications: [{ ...PROOF, amount: 750 }], amountChanges: [], closedAt: NOW, closedBy: 'PAYMENT' as const };
    const next = removeProofPayment({ state: { ...STATE, history: [closed] }, proofId: 'p1', now: NOW });
    expect([next?.dueDay, next?.history[0]?.appliedTotal, next?.history[0]?.applications, next?.shortfall])
      .toStrictEqual(['2026-12-07', 0, [], { dueDay: '2026-11-30', amount: 750 }]);
  });

  it('ese comprobante no estaba aplicado → null', () => {
    expect(removeProofPayment({ state: STATE, proofId: 'otro', now: NOW })).toBeNull();
  });
});

// "NO PASA B1" (Arquitecto): la revisión va en UNA escritura y el doble clic o dos revisiones en desorden dejan UNA
// sola aplicación del comprobante.
describe('reviewProofPayment · una revisión, una escritura', () => {
  const VALIDATED = { amount: 300, paidOn: '2026-12-07', by: 'ana' };

  it('validar → se aplica una vez', () => {
    const next = reviewProofPayment({ state: STATE, proofId: 'p1', wasValidated: false, validated: VALIDATED, now: NOW });
    expect([next?.appliedTotal, next?.applications]).toStrictEqual([300, [PROOF]]);
  });

  it('el mismo comprobante otra vez (doble clic, aún no se veía validado) → null, sin sumar dos veces', () => {
    const once = { ...STATE, appliedTotal: 300, applications: [PROOF] };
    expect(reviewProofPayment({ state: once, proofId: 'p1', wasValidated: false, validated: VALIDATED, now: NOW })).toBeNull();
  });

  it('ya aplicado en un pago cerrado del historial → null', () => {
    const closed = { dueDay: '2026-11-30', originalAmount: 300, currentAmount: null, appliedTotal: 300, applications: [PROOF], amountChanges: [], closedAt: NOW, closedBy: 'PAYMENT' as const };
    expect(reviewProofPayment({ state: { ...STATE, history: [closed] }, proofId: 'p1', wasValidated: false, validated: VALIDATED, now: NOW })).toBeNull();
  });

  it('validado → validado con otro monto → el monto nuevo, una sola aplicación', () => {
    const once = { ...STATE, appliedTotal: 300, applications: [PROOF] };
    const next = reviewProofPayment({ state: once, proofId: 'p1', wasValidated: true, validated: { ...VALIDATED, amount: 500 }, now: NOW });
    expect([next?.appliedTotal, next?.applications]).toStrictEqual([500, [{ ...PROOF, amount: 500 }]]);
  });

  it('validado → rechazado → se quita; pendiente → rechazado → null', () => {
    const once = { ...STATE, appliedTotal: 300, applications: [PROOF] };
    expect(reviewProofPayment({ state: once, proofId: 'p1', wasValidated: true, validated: null, now: NOW })?.appliedTotal).toBe(0);
    expect(reviewProofPayment({ state: STATE, proofId: 'p1', wasValidated: false, validated: null, now: NOW })).toBeNull();
  });

  it('llegó después del día de su pago → se aplica como no a tiempo', () => {
    const next = reviewProofPayment({ state: STATE, proofId: 'p1', wasValidated: false, validated: { ...VALIDATED, paidOn: '2026-12-08' }, now: NOW });
    expect(next?.applications[0]?.onTime).toBe(false);
  });
});

// spec-19 "Funcionamiento": la fecha del aviso sale del pago al que se aplicó el comprobante.
describe('proofPaymentDay · el pago al que se aplicó', () => {
  const closed = { dueDay: '2026-11-30', originalAmount: 750, currentAmount: null, appliedTotal: 300, applications: [PROOF], amountChanges: [], closedAt: NOW, closedBy: 'PAYMENT' as const };

  it.each([
    ['en el pago que toca', { ...STATE, applications: [PROOF] }, '2026-12-07'],
    ['en un pago cerrado', { ...STATE, history: [closed] }, '2026-11-30'],
    ['no está aplicado', STATE, null]
  ])('%s → %j', (_label, state, day) => {
    expect(proofPaymentDay({ state, proofId: 'p1' })).toBe(day);
  });
});

describe('linkedCreditNumbers · a qué crédito se aplica', () => {
  it.each([
    ['CR-000.123', '000456', ['000123', '000456']],
    ['000123', '000123', ['000123']],
    [null, '000456', ['000456']],
    ['sin dígitos', null, []]
  ])('comprobante %j y teléfono %j → %j', (proofNumber, phoneCreditNumber, numbers) => {
    expect(linkedCreditNumbers({ proofNumber, phoneCreditNumber, translations: new Map() })).toStrictEqual(numbers);
  });

  // spec-56 E1c (borde 8): el número tecleado que es el número de cliente de ese teléfono se cambia por su crédito sin
  // liquidar; si no se tradujo (ambiguo o sin crédito sin liquidar, "Bordes de E1c" 3) se queda lo tecleado.
  it.each([
    ['número de cliente "12-34" con traducción → su crédito 7777', '12-34', new Map([['1234', '7777']]), ['7777', '000456']],
    ['número de cliente sin traducción → lo tecleado', '1234', new Map(), ['1234', '000456']]
  ])('%s', (_label, proofNumber, translations, numbers) => {
    expect(linkedCreditNumbers({ proofNumber, phoneCreditNumber: '000456', translations })).toStrictEqual(numbers);
  });
});
