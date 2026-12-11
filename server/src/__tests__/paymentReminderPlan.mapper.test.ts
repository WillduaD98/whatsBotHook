// El plan del recordatorio de pago por días HÁBILES (spec-50 E2, mappers/paymentReminderPlan.mapper.ts y
// `countBusinessDaysBefore`), puro, con fechas concretas. Esperados literales del spec ("Bordes" 3, 4 y 8, corrección de
// WD sobre días inhábiles):
// - pago el viernes: miércoles −2, jueves −1, viernes 0, lunes 1, martes 2, miércoles 3 o más; antes de −2, aún no toca;
// - pago el lunes: jueves −2, viernes −1;
// - en un día inhábil (sábado, domingo, festivo o día agregado) no aplica ningún recordatorio: DIA_INHABIL (el sábado
//   después de un pago del viernes NO es atraso);
// - `dueDay` se usa tal cual: si es inhábil (festivo o agregado), −1 y −2 se cuentan desde él y el atraso empieza el
//   siguiente día hábil.
import { afterEach, describe, expect, it } from 'vitest';
import { reminderPlanForDay } from '../mappers/paymentReminderPlan.mapper.js';
import { setCalendarOverrides } from '../utils/calendarOverrides.js';
import { countBusinessDaysBefore } from '../utils/fecha.js';

const NOT_YET = { kind: 'NOT_YET' };
const MINUS_2 = { kind: 'PILOTO', template: 'faltan_dos_dias_pago_racha' };
const MINUS_1 = { kind: 'PILOTO', template: 'streak_alert' };
const DUE_DAY = { kind: 'PILOTO', template: 'due_date_action' };
const LATE_1 = { kind: 'GENERIC', reminderKind: 'atraso' };
const LATE_2 = { kind: 'GENERIC', reminderKind: 'atraso2' };
const LATE_3 = { kind: 'GENERIC', reminderKind: 'atrasolargo' };
const NON_BUSINESS = { kind: 'DIA_INHABIL' };

afterEach(() => {
  setCalendarOverrides({ overrides: [] });
});

describe('countBusinessDaysBefore: días hábiles desde `from` (incluido) hasta antes de `to`', () => {
  it.each([
    { label: 'pago vie 18 dic, desde el mié 16', from: '2026-12-16', to: '2026-12-18', count: 2 },
    { label: 'desde el jue 17', from: '2026-12-17', to: '2026-12-18', count: 1 },
    { label: 'pago lun 14, desde el jue 10 (sáb y dom no cuentan)', from: '2026-12-10', to: '2026-12-14', count: 2 },
    { label: 'el mismo día', from: '2026-12-18', to: '2026-12-18', count: 0 },
    { label: '`to` antes de `from`', from: '2026-12-18', to: '2026-12-16', count: 0 },
    { label: 'con tope 3 aunque falten más', from: '2026-12-01', to: '2026-12-18', count: 3 }
  ])('$label → $count', ({ from, to, count }) => {
    expect(countBusinessDaysBefore({ from, to, limit: 3 })).toBe(count);
  });
});

describe('pago el viernes 18 de diciembre de 2026', () => {
  it.each([
    { today: '2026-12-14', label: 'lun 14 (−4)', plan: NOT_YET },
    { today: '2026-12-15', label: 'mar 15 (−3)', plan: NOT_YET },
    { today: '2026-12-16', label: 'mié 16 (−2)', plan: MINUS_2 },
    { today: '2026-12-17', label: 'jue 17 (−1)', plan: MINUS_1 },
    { today: '2026-12-18', label: 'vie 18 (día de pago)', plan: DUE_DAY },
    { today: '2026-12-19', label: 'sáb 19 (no es atraso)', plan: NON_BUSINESS },
    { today: '2026-12-20', label: 'dom 20', plan: NON_BUSINESS },
    { today: '2026-12-21', label: 'lun 21 (1 de atraso)', plan: LATE_1 },
    { today: '2026-12-22', label: 'mar 22 (2)', plan: LATE_2 },
    { today: '2026-12-23', label: 'mié 23 (3)', plan: LATE_3 },
    { today: '2026-12-24', label: 'jue 24 (4)', plan: LATE_3 },
    { today: '2026-12-25', label: 'vie 25 (Navidad)', plan: NON_BUSINESS },
    { today: '2026-12-28', label: 'lun 28 (5)', plan: LATE_3 }
  ])('$label → $plan.kind', ({ today, plan }) => {
    expect(reminderPlanForDay({ dueDay: '2026-12-18', today })).toStrictEqual(plan);
  });
});

describe('pago el lunes 14 de diciembre de 2026: −2 el jueves, −1 el viernes (nunca coinciden)', () => {
  it.each([
    { today: '2026-12-09', plan: NOT_YET },
    { today: '2026-12-10', plan: MINUS_2 },
    { today: '2026-12-11', plan: MINUS_1 },
    { today: '2026-12-12', plan: NON_BUSINESS },
    { today: '2026-12-14', plan: DUE_DAY },
    { today: '2026-12-15', plan: LATE_1 }
  ])('$today → $plan.kind', ({ today, plan }) => {
    expect(reminderPlanForDay({ dueDay: '2026-12-14', today })).toStrictEqual(plan);
  });
});

describe('el día de pago es inhábil: se usa tal cual', () => {
  it.each([
    { today: '2026-12-23', plan: MINUS_2 },
    { today: '2026-12-24', plan: MINUS_1 },
    { today: '2026-12-25', plan: NON_BUSINESS },
    { today: '2026-12-28', plan: LATE_1 },
    { today: '2026-12-29', plan: LATE_2 }
  ])('pago el vie 25 de diciembre (festivo): $today → $plan.kind', ({ today, plan }) => {
    expect(reminderPlanForDay({ dueDay: '2026-12-25', today })).toStrictEqual(plan);
  });

  it('pago el mié 13 de enero de 2027 que WD agregó como inhábil: lun 11 −2, mar 12 −1, mié 13 nada, jue 14 atraso 1', () => {
    setCalendarOverrides({ overrides: [{ day: '2027-01-13', kind: 'AGREGAR' }] });
    const plans = ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14'].map((today) => reminderPlanForDay({ dueDay: '2027-01-13', today }));
    expect(plans).toStrictEqual([MINUS_2, MINUS_1, NON_BUSINESS, LATE_1]);
  });

  it('un festivo que WD quitó (2 de noviembre de 2027) vuelve a ser hábil: ese día de pago es día 0', () => {
    setCalendarOverrides({ overrides: [{ day: '2027-11-02', kind: 'QUITAR' }] });
    expect(reminderPlanForDay({ dueDay: '2027-11-02', today: '2027-11-02' })).toStrictEqual(DUE_DAY);
  });
});
