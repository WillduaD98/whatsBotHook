// Reglas puras de la racha automática (spec-33), sin BD: el efecto al cubrir un pago (mappers/creditPayment.mapper.ts
// con mappers/creditStreak.mapper.ts), deshacerlo, el reinicio automático y los efectos pendientes. Esperados desde
// spec-33 (WD 2026-12-09) con la tabla corregida ("Decisiones de WD sobre los riesgos del Revisor", punto 3), las
// "Decisiones técnicas" y las "Confirmaciones de WD":
// - días hábiles tarde = días hábiles de México en (día que tocaba, día que pagó]; un festivo no cuenta;
// - cubrir a tiempo o 1 día hábil tarde → +1 (INCREMENT); 2 o más → la racha vuelve a 1 (RESTART); cubrirlo después
//   del reinicio automático → 1 (RESTART); en partes cuenta una vez, con el día de la parte que lo completa;
// - "Actualizar monto" que lo deja cubierto cuenta; un cierre del CSV no;
// - deshacer ("Deshacer un pago viejo", WD): solo si es el último efecto del crédito, un +1 resta 1 (DECREMENT) y un pago
//   que dejó la racha en 1 (RESTART) la deja en 0 (CANCEL); si después hubo cualquier efecto, no cambia (KEEP); volver a
//   cubrirlo cuenta otra vez;
// - reinicio automático al TERCER día hábil sin cubrir (WD, opción C), una sola vez, solo desde 2026-12-09.
import { describe, expect, it } from 'vitest';
import { applyCsvPayment, applyPayment, removeProofPayment, updateAmount } from '../mappers/creditPayment.mapper.js';
import { markAutomaticReset, pendingStreakEffects } from '../mappers/creditStreak.mapper.js';
import { openOn, paidPhysically } from './helpers/creditStreakFixtures.js';

const AT = new Date('2026-12-17T18:00:00.000Z');
const LATER = new Date('2026-12-18T18:00:00.000Z');

describe('cubrir un pago · cuánto cambia la racha', () => {
  it.each([
    { label: 'lun 14/12 pagado el mismo día (0 tarde)', dueDay: '2026-12-14', paidOn: '2026-12-14', change: 'INCREMENT' },
    { label: 'lun 14/12 pagado el mar 15 (1 día hábil tarde)', dueDay: '2026-12-14', paidOn: '2026-12-15', change: 'INCREMENT' },
    { label: 'lun 14/12 pagado el mié 16 (2 días hábiles tarde)', dueDay: '2026-12-14', paidOn: '2026-12-16', change: 'RESTART' },
    { label: 'lun 14/12 pagado antes, el vie 11', dueDay: '2026-12-14', paidOn: '2026-12-11', change: 'INCREMENT' },
    { label: 'vie 13/03 pagado el mar 17 (el lun 16 es festivo: 1 tarde)', dueDay: '2026-03-13', paidOn: '2026-03-17', change: 'INCREMENT' },
    { label: 'vie 13/03 pagado el mié 18 (2 tarde)', dueDay: '2026-03-13', paidOn: '2026-03-18', change: 'RESTART' },
    { label: 'le toca el sáb 19/12 y paga el lun 21 hábil (1 tarde)', dueDay: '2026-12-19', paidOn: '2026-12-21', change: 'INCREMENT' }
  ])('$label → $change, pendiente de aplicar al perfil', ({ dueDay, paidOn, change }) => {
    const next = applyPayment({ state: openOn({ dueDay }), application: paidPhysically({ amount: 750, paidOn, onTime: false, at: AT }), now: AT });
    expect(next.history[0]?.streakEffects).toStrictEqual([{ key: `${dueDay}:2026-12-17T18:00:00.000Z`, change, appliedAt: null }]);
    expect(next.streakEffects).toStrictEqual([]);
  });

  it('en partes → la primera no cuenta; cuenta una vez, con el día de la parte que lo completa (mié 16: 2 tarde)', () => {
    const partial = applyPayment({ state: openOn({ dueDay: '2026-12-14' }), application: paidPhysically({ amount: 300, paidOn: '2026-12-14', onTime: true, at: AT }), now: AT });
    expect(partial.streakEffects).toStrictEqual([]);
    const covered = applyPayment({ state: partial, application: paidPhysically({ amount: 450, paidOn: '2026-12-16', onTime: false, at: LATER }), now: LATER });
    expect(covered.history[0]?.streakEffects).toStrictEqual([{ key: '2026-12-14:2026-12-18T18:00:00.000Z', change: 'RESTART', appliedAt: null }]);
  });

  it('se cubre después del reinicio automático → la racha vuelve a 1 (RESTART), sin quitar el reinicio', () => {
    const reset = { key: '2026-12-14:reset', change: 'RESET' as const, appliedAt: AT };
    const state = { ...openOn({ dueDay: '2026-12-14' }), streakEffects: [reset] };
    const next = applyPayment({ state, application: paidPhysically({ amount: 750, paidOn: '2026-12-18', onTime: false, at: LATER }), now: LATER });
    expect(next.history[0]?.streakEffects).toStrictEqual([reset, { key: '2026-12-14:2026-12-18T18:00:00.000Z', change: 'RESTART', appliedAt: null }]);
  });

  it('"Actualizar monto" que lo deja cubierto → cuenta, con el día del último pago aplicado (mar 15: 1 tarde → +1)', () => {
    const paid = paidPhysically({ amount: 750, paidOn: '2026-12-15', onTime: false, at: AT });
    const state = { ...openOn({ dueDay: '2026-12-14' }), currentAmount: 1000, appliedTotal: 750, applications: [paid] };
    const next = updateAmount({ state, amount: 750, by: 'ana', now: LATER });
    expect(next.history[0]?.streakEffects).toStrictEqual([{ key: '2026-12-14:2026-12-17T18:00:00.000Z', change: 'INCREMENT', appliedAt: null }]);
  });

  it('el CSV lo deja cubierto (misma fecha) → se cierra sin efecto en la racha', () => {
    const paid = paidPhysically({ amount: 750, paidOn: '2026-12-14', onTime: true, at: AT });
    const state = { ...openOn({ dueDay: '2026-12-14' }), originalAmount: 900, appliedTotal: 750, applications: [paid] };
    const next = applyCsvPayment({ state, payment: { dueDay: '2026-12-14', amount: 750 }, now: LATER });
    expect(next.history[0]?.streakEffects).toStrictEqual([]);
  });
});

describe('deshacer un comprobante · revierte lo que hizo ese pago', () => {
  const PROOF = { kind: 'PROOF' as const, proofId: 'p1', amount: 750, paidOn: '2026-12-14', onTime: true, by: 'ana', at: AT };
  const COUNTED = { key: '2026-12-14:2026-12-17T18:00:00.000Z', change: 'INCREMENT' as const, appliedAt: AT };
  /** El lun 14/12 cubierto con ese comprobante, que sumó +1 en la racha. */
  const CLOSED = {
    dueDay: '2026-12-14', originalAmount: 750, currentAmount: null, appliedTotal: 750, applications: [PROOF], amountChanges: [],
    closedAt: AT, closedBy: 'PAYMENT' as const, streakEffects: [COUNTED]
  };

  it('el pago había sumado +1 → −1 pendiente (DECREMENT); queda el faltante', () => {
    const state = { ...openOn({ dueDay: '2026-12-21' }), history: [CLOSED] };
    const next = removeProofPayment({ state, proofId: 'p1', now: LATER });
    expect(next?.history[0]?.streakEffects).toStrictEqual([COUNTED, { key: `${COUNTED.key}:undo`, change: 'DECREMENT', appliedAt: null }]);
    expect(next?.shortfall).toStrictEqual({ dueDay: '2026-12-14', amount: 750 });
  });

  it('el pago había sumado +1 pero después hubo un reinicio automático → la racha no cambia (KEEP, ya aplicado)', () => {
    const later = { ...openOn({ dueDay: '2026-12-21' }), streakEffects: [{ key: '2026-12-21:reset', change: 'RESET' as const, appliedAt: AT }] };
    const next = removeProofPayment({ state: { ...later, history: [CLOSED] }, proofId: 'p1', now: LATER });
    expect(next?.history[0]?.streakEffects).toStrictEqual([COUNTED, { key: `${COUNTED.key}:undo`, change: 'KEEP', appliedAt: LATER }]);
  });

  // "Deshacer un pago viejo" (WD): solo mueve la racha si es el último efecto del crédito.
  it('+1 seguido de otro +1 (semana siguiente) y se deshace el primero → la racha no cambia (KEEP, ya aplicado)', () => {
    const nextWeek = { ...CLOSED, dueDay: '2026-12-21', applications: [], streakEffects: [{ key: '2026-12-21:x', change: 'INCREMENT' as const, appliedAt: AT }] };
    const state = { ...openOn({ dueDay: '2026-12-28' }), history: [CLOSED, nextWeek] };
    const next = removeProofPayment({ state, proofId: 'p1', now: LATER });
    expect(next?.history[0]?.streakEffects).toStrictEqual([COUNTED, { key: `${COUNTED.key}:undo`, change: 'KEEP', appliedAt: LATER }]);
  });

  it('el pago había dejado la racha en 1 (RESTART) → 0 pendiente (CANCEL)', () => {
    const restarted = { ...COUNTED, change: 'RESTART' as const };
    const state = { ...openOn({ dueDay: '2026-12-21' }), history: [{ ...CLOSED, streakEffects: [restarted] }] };
    const next = removeProofPayment({ state, proofId: 'p1', now: LATER });
    expect(next?.history[0]?.streakEffects).toStrictEqual([restarted, { key: `${COUNTED.key}:undo`, change: 'CANCEL', appliedAt: null }]);
  });

  it('deshecho y vuelto a cubrir con un pago físico → cuenta otra vez, con su fecha real y otra clave', () => {
    const undone = removeProofPayment({ state: { ...openOn({ dueDay: '2026-12-21' }), history: [CLOSED] }, proofId: 'p1', now: LATER });
    const redo = applyPayment({ state: undone ?? openOn({ dueDay: '2026-12-21' }), application: paidPhysically({ amount: 750, paidOn: '2026-12-15', onTime: false, at: LATER }), now: LATER });
    expect(redo.history[0]?.streakEffects?.at(-1)).toStrictEqual({ key: '2026-12-14:2026-12-18T18:00:00.000Z', change: 'INCREMENT', appliedAt: null });
  });
});

describe('markAutomaticReset · al tercer día hábil sin cubrir (WD, opción C)', () => {
  it.each([
    { label: 'lun 14/12, hoy mié 16 (2 hábiles)', dueDay: '2026-12-14', today: '2026-12-16' },
    { label: 'jue 24/12, hoy mar 29 (vie 25 festivo: 2 hábiles)', dueDay: '2026-12-24', today: '2026-12-29' },
    { label: 'lun 07/12, antes del arranque (09/12), hoy jue 10', dueDay: '2026-12-07', today: '2026-12-10' },
    { label: 'mié 09/12 (el día de arranque), hoy vie 11 (2 hábiles)', dueDay: '2026-12-09', today: '2026-12-11' }
  ])('$label → no se reinicia (null)', ({ dueDay, today }) => {
    expect(markAutomaticReset({ state: openOn({ dueDay }), now: new Date(`${today}T18:00:00.000Z`) })).toBeNull();
  });

  it.each([
    { label: 'lun 14/12, hoy jue 17 (3 hábiles)', dueDay: '2026-12-14', today: '2026-12-17' },
    { label: 'jue 24/12, hoy mié 30 (3 hábiles, sin contar el festivo)', dueDay: '2026-12-24', today: '2026-12-30' },
    { label: 'mié 09/12 (el día de arranque cuenta), hoy lun 14 (3 hábiles)', dueDay: '2026-12-09', today: '2026-12-14' }
  ])('$label → RESET pendiente', ({ dueDay, today }) => {
    expect(markAutomaticReset({ state: openOn({ dueDay }), now: new Date(`${today}T18:00:00.000Z`) })?.streakEffects).toStrictEqual([{ key: `${dueDay}:reset`, change: 'RESET', appliedAt: null }]);
  });

  // spec-42 (P6): un crédito liquidado ya no tiene pago por cubrir; el barrido no le marca RESET.
  it('liquidado (lun 14/12 cubierto, hoy jue 17: 3 hábiles) → no se reinicia (null)', () => {
    const state = { ...openOn({ dueDay: '2026-12-14' }), settledAt: new Date('2026-12-14T18:00:00.000Z') };
    expect(markAutomaticReset({ state, now: new Date('2026-12-17T18:00:00.000Z') })).toBeNull();
  });

  it('ya tuvo su reinicio → no otra vez (null)', () => {
    const state = { ...openOn({ dueDay: '2026-12-14' }), streakEffects: [{ key: '2026-12-14:reset', change: 'RESET' as const, appliedAt: AT }] };
    expect(markAutomaticReset({ state, now: new Date('2026-12-18T18:00:00.000Z') })).toBeNull();
  });
});

describe('pendingStreakEffects · lo que falta aplicar en el perfil', () => {
  it('primero los del historial (más viejos), luego el que toca; solo los no aplicados', () => {
    const applied = { key: 'a', change: 'INCREMENT' as const, appliedAt: AT };
    const closedPending = { key: 'b', change: 'DECREMENT' as const, appliedAt: null };
    const currentPending = { key: 'c', change: 'RESET' as const, appliedAt: null };
    const closed = {
      dueDay: '2026-12-14', originalAmount: 750, currentAmount: null, appliedTotal: 0, applications: [], amountChanges: [],
      closedAt: AT, closedBy: 'PAYMENT' as const, streakEffects: [applied, closedPending]
    };
    const state = { ...openOn({ dueDay: '2026-12-21' }), history: [closed], streakEffects: [currentPending] };
    expect(pendingStreakEffects({ state })).toStrictEqual([{ effect: closedPending, inHistory: true }, { effect: currentPending, inHistory: false }]);
  });
});
