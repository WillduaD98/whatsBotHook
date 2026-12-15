// Piezas puras de la pantalla Cartera (mappers/portfolio.mapper.ts, spec-18 B1), sin BD. Esperados desde spec-18:
// - Regla 3: estados contra hoy (hora de México): al corriente (fecha posterior), vence hoy (es hoy), atrasado con sus
//   días (07/12 → el 08/12 lleva 1 día). spec-50 E4: la pestaña la pone el aggregate y los días son hábiles.
// - Regla 5: el aviso "Actualizar monto" desde el día 1 de atraso, nunca el día de la fecha; se quita por hoy al
//   actualizar ("Inventario B1": atrasado y `amountUpdatedDay` ≠ hoy). Lo que toca = el actualizado o el original.
// - "Respuestas de WD" (regla 2) y "Motivos exactos" (3): el siguiente pago +7; un festivo pasa al siguiente día hábil
//   y la semana que sigue vuelve a su día (16/11/2026 → 17/11/2026; el siguiente, 23/11/2026).
// - "Plantilla sugerida": hoy → recordatorio_hoy_es_tu_pago; 1 día → pago_atrasado; 2 → regulariza_tu_pago; 3 o más →
//   pago_atrasado_cobranza (cortes literales, §4). Al corriente, ninguna.
// - spec-27 "Regla": desde la Cartera, de −2 al día de pago va la plantilla del piloto y antes "aún no toca"; el DTO
//   `reminder` es la unión NOT_YET / PILOTO (needsBenefit solo en −2) / GENERIC (el genérico de atraso con sus datos).
// - "Diseño técnico": entradas con Zod; forma inválida → 400 "Revisa los datos e intenta de nuevo.".
import { Types } from 'mongoose';
import { afterEach, describe, expect, it } from 'vitest';
import { portfolioReminderPlanFor, reminderKindFor } from '../mappers/paymentReminderPlan.mapper.js';
import {
  portfolioLookupOf,
  toAmountUpdateBody,
  toLastReminderDto,
  toPhysicalPaymentBody,
  toPortfolioCreditNumber,
  toPortfolioPage,
  toPortfolioPageDto,
  toPortfolioQuery,
  toPortfolioReminderBody,
  toPortfolioRowDto,
  toReminderFields
} from '../mappers/portfolio.mapper.js';
import { setCalendarOverrides } from '../utils/calendarOverrides.js';
import type { CreditPaymentFixture, PortfolioRowAtInput, PortfolioRowFixture } from './helpers/portfolioTest.types.js';

const TODAY = '2026-12-08';
const AT = new Date('2026-12-08T17:00:00.000Z');
const INVALID = expect.objectContaining({ status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' });

/** El renglón de un crédito con ese día que toca (sin nada aplicado) y la pestaña que le puso el aggregate. */
function rowAt(input: PortfolioRowAtInput): PortfolioRowFixture {
  const payment: CreditPaymentFixture = {
    _id: new Types.ObjectId(), numeroCredito: '000123', revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 750,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    updatedAt: AT, ...input.overrides
  };
  // spec-40: el aggregate deja `lastReminder` en cada renglón (null si nunca se le mandó uno desde la Cartera).
  // spec-42: y su racha del piloto (null sin un único perfil). spec-55 E3a (cambio declarado): y su nivel con el nombre y
  // la recompensa del catálogo (null sin perfil único).
  // spec-50 E4 (cambio declarado): la pestaña la calcula el aggregate (portfolioPipeline.test.ts); el mapper la lee.
  return { ...payment, creditName: 'Ana Ruiz', clientNumber: null, waId: '525512345678', lastReminder: null, streak: null, tab: input.tab, level: null, levelName: null, levelReward: null };
}

describe('reminderKindFor · plantilla por días de atraso', () => {
  // spec-18 "Bordes de Tests" (3): al corriente (días negativos) → `antes`.
  it.each([[-1, 'antes'], [-6, 'antes'], [0, 'hoy'], [1, 'atraso'], [2, 'atraso2'], [3, 'atrasolargo'], [10, 'atrasolargo']])('%j días → %j', (lateDays, kind) => {
    expect(reminderKindFor({ lateDays })).toBe(kind);
  });
});

// spec-27 "Regla" (WD): faltan más de 2 → aún no toca; −2, −1 y día de pago → la plantilla del piloto; atraso → el
// genérico de siempre.
describe('portfolioReminderPlanFor · qué hace "Recordatorio" por días respecto del pago', () => {
  it.each([
    [-10, { kind: 'NOT_YET' }],
    [-3, { kind: 'NOT_YET' }],
    [-2, { kind: 'PILOTO', template: 'faltan_dos_dias_pago_racha' }],
    [-1, { kind: 'PILOTO', template: 'streak_alert' }],
    [0, { kind: 'PILOTO', template: 'due_date_action' }],
    [1, { kind: 'GENERIC', reminderKind: 'atraso' }],
    [2, { kind: 'GENERIC', reminderKind: 'atraso2' }],
    [3, { kind: 'GENERIC', reminderKind: 'atrasolargo' }],
    [10, { kind: 'GENERIC', reminderKind: 'atrasolargo' }]
  ])('%j días → %j', (lateDays, plan) => {
    expect(portfolioReminderPlanFor({ lateDays })).toStrictEqual(plan);
  });
});

describe('toPortfolioRowDto · el renglón con su estado contra hoy', () => {
  // spec-50 E4: hoy martes 8 es hábil, así que el último día hábil es hoy y todo lo anterior va en "Atrasados" (la
  // pestaña la pone el aggregate). Los días de atraso del renglón cuentan días HÁBILES después del pago hasta hoy.
  it.each([
    // spec-27: el panel recibe qué hará el botón; solo la de −2 pide elegir el beneficio.
    ['2026-12-11', 'current', { lateDays: 0, needsAmountUpdate: false, reminder: { kind: 'NOT_YET' } }],
    ['2026-12-10', 'current', { lateDays: 0, needsAmountUpdate: false, reminder: { kind: 'PILOTO', template: 'faltan_dos_dias_pago_racha', needsBenefit: true } }],
    ['2026-12-09', 'current', { lateDays: 0, needsAmountUpdate: false, reminder: { kind: 'PILOTO', template: 'streak_alert', needsBenefit: false } }],
    ['2026-12-08', 'today', { lateDays: 0, needsAmountUpdate: false, reminder: { kind: 'PILOTO', template: 'due_date_action', needsBenefit: false } }],
    ['2026-12-07', 'late', { lateDays: 1, needsAmountUpdate: true, reminder: { kind: 'GENERIC', reminderKind: 'atraso', template: 'pago_atrasado' } }],
    // spec-50 E4 (cambio declarado): domingo 6 → hábiles de atraso: lunes 7 y martes 8 = 2 (no cambia).
    ['2026-12-06', 'late', { lateDays: 2, needsAmountUpdate: true, reminder: { kind: 'GENERIC', reminderKind: 'atraso2', template: 'regulariza_tu_pago' } }],
    // spec-50 E4 (cambio declarado): pago el sábado 5 → hábiles de atraso el lunes 7 (1) y hoy martes 8 (2): lateDays
    // 2 (eran 3 naturales), igual que el recordatorio de E2.
    ['2026-12-05', 'late', { lateDays: 2, needsAmountUpdate: true, reminder: { kind: 'GENERIC', reminderKind: 'atraso2', template: 'regulariza_tu_pago' } }]
  ] as const)('fecha %j en la pestaña %j → %j', (dueDay, tab, state) => {
    expect(toPortfolioRowDto({ row: rowAt({ dueDay, tab }), today: TODAY, pendingProofs: 0 })).toMatchObject({ tab, ...state });
  });

  // spec-50 E2 (WD): en un día inhábil el renglón no anuncia ninguna plantilla; el sábado después de un pago del viernes
  // no es atraso (el botón se ve deshabilitado con el texto aprobado).
  it('sábado 12 de diciembre con pago el viernes 11 → reminder DIA_INHABIL', () => {
    expect(toPortfolioRowDto({ row: rowAt({ dueDay: '2026-12-11', tab: 'today' }), today: '2026-12-12', pendingProofs: 0 }).reminder).toStrictEqual({ kind: 'DIA_INHABIL' });
  });

  it('atrasado y ya actualizado hoy → sin aviso; lo que toca es el monto actualizado y su último cambio en ISO', () => {
    const change = { by: 'ana', at: AT, from: 750, to: 900 };
    const row = rowAt({ dueDay: '2026-12-07', tab: 'late', overrides: { currentAmount: 900, amountUpdatedDay: TODAY, amountChanges: [change] } });
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 0 })).toMatchObject({
      needsAmountUpdate: false, originalAmount: 750, currentAmount: 900, amountDue: 900, pending: 900,
      lastAmountChange: { by: 'ana', at: '2026-12-08T17:00:00.000Z', from: 750, to: 900 }
    });
  });

  it('actualizado ayer y sigue atrasado → el aviso vuelve hoy', () => {
    const row = rowAt({ dueDay: '2026-12-06', tab: 'late', overrides: { currentAmount: 900, amountUpdatedDay: '2026-12-07' } });
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 0 }).needsAmountUpdate).toBe(true);
  });

  it('el renglón completo: comprobantes y pagos físicos por separado, lo pendiente, el faltante y el siguiente pago', () => {
    const application = { proofId: null, paidOn: TODAY, onTime: true, by: 'ana', at: AT };
    const applications = [
      { ...application, kind: 'PROOF' as const, proofId: 'p1', amount: 200 },
      { ...application, kind: 'PROOF' as const, proofId: 'p2', amount: 100.5 },
      { ...application, kind: 'PHYSICAL' as const, amount: 50 }
    ];
    const shortfall = { dueDay: '2026-12-01', amount: 120 };
    const row = rowAt({ dueDay: '2026-12-09', tab: 'current', overrides: { appliedTotal: 350.5, applications, shortfall } });
    // spec-37 (cambio declarado): el renglón lleva cuántos comprobantes por revisar le cuenta la regla de la liga.
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 2 })).toStrictEqual({
      pendingProofs: 2,
      // spec-56 E1c (cambio declarado): el número de cliente del crédito, junto al nombre (null si no tiene).
      numeroCredito: '000123', creditName: 'Ana Ruiz', clientNumber: null, waId: '525512345678', tab: 'current', dueDay: '2026-12-09', lateDays: 0,
      originalAmount: 750, currentAmount: null, amountDue: 750, appliedTotal: 350.5, pending: 399.5, needsAmountUpdate: false,
      proofCount: 2, proofTotal: 300.5, physicalTotal: 50, lastAmountChange: null, shortfall, nextDueDay: '2026-12-16',
      reminder: { kind: 'PILOTO', template: 'streak_alert', needsBenefit: false },
      // spec-40 (cambio declarado): sin recordatorio mandado desde la Cartera → null.
      lastReminder: null,
      // spec-42 (cambio declarado): sin avance cargado y sin un único perfil del piloto → null.
      progress: null,
      streak: null,
      // spec-50 E2 (cambio declarado): las preferencias de recordatorio; sin guardar → el beneficio por defecto y sin acuerdo.
      reminderPrefs: { benefit: 'diferentes plazos en tu próximo crédito', withAgreement: null },
      // spec-55 E3a (cambio declarado): el nivel del perfil y su nombre y recompensa del catálogo; sin perfil → null.
      level: null, levelName: null, levelReward: null
    });
  });

  // spec-55 E3a ("Bordes de E3a" 7): el renglón lleva el nivel y, del catálogo, su nombre y su recompensa ("" se queda "").
  it.each([
    ['nivel 3 en el catálogo', { level: 3, levelName: 'Confianza', levelReward: 'aumento pequeño de monto' }],
    ['nivel 1 con recompensa vacía', { level: 1, levelName: 'Arranque', levelReward: '' }],
    ['nivel 7 fuera del catálogo', { level: 7, levelName: null, levelReward: null }]
  ])('%s → %j', (_label, levelFields) => {
    const row = { ...rowAt({ dueDay: '2026-12-09', tab: 'current' }), ...levelFields };
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 0 })).toMatchObject(levelFields);
  });

  it.each([
    ['su día normal +7 cae en festivo (lun 16/11/2026) → el siguiente día hábil, mar 17/11/2026', '2026-11-09', '2026-11-17'],
    ['la semana siguiente vuelve a su día (desde el lunes 16/11, no desde el martes 17)', '2026-11-16', '2026-11-23']
  ])('siguiente pago: %s', (_label, scheduledDay, nextDueDay) => {
    const row = rowAt({ dueDay: scheduledDay, tab: 'late', overrides: { scheduledDay } });
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 0 }).nextDueDay).toBe(nextDueDay);
  });
});

// spec-50 E4 (Bordes 1–4 y 7, WD 2026-12-12): atrasado ⇔ el pago es anterior al último día hábil que no pasa de hoy
// (hoy mismo si es hábil). Un pago vencido sin 1 día hábil de atraso (fin de semana o festivo) sigue en "Hoy", sin días
// de atraso ni "Actualizar monto". Un día que agrega WD cuenta igual que un festivo.
describe('portfolioLookupOf · hoy y el último día hábil de la lectura (spec-50 E4)', () => {
  afterEach(() => {
    setCalendarOverrides({ overrides: [] });
  });

  it.each([
    ['martes 8/12/2026 (hábil) → él mismo', '2026-12-08T12:00:00-06:00', { today: '2026-12-08', lastBusinessDay: '2026-12-08' }],
    ['sábado 12/12 → viernes 11', '2026-12-12T12:00:00-06:00', { today: '2026-12-12', lastBusinessDay: '2026-12-11' }],
    ['domingo 13/12 → viernes 11', '2026-12-13T12:00:00-06:00', { today: '2026-12-13', lastBusinessDay: '2026-12-11' }],
    ['lunes 14/12 → él mismo', '2026-12-14T12:00:00-06:00', { today: '2026-12-14', lastBusinessDay: '2026-12-14' }],
    ['sábado 14/03/2026 → viernes 13', '2026-03-14T12:00:00-06:00', { today: '2026-03-14', lastBusinessDay: '2026-03-13' }],
    ['lunes 16/03/2026, festivo → viernes 13', '2026-03-16T12:00:00-06:00', { today: '2026-03-16', lastBusinessDay: '2026-03-13' }],
    ['martes 17/03/2026 → él mismo', '2026-03-17T12:00:00-06:00', { today: '2026-03-17', lastBusinessDay: '2026-03-17' }],
    ['23:30 del domingo 13/12 en México (ya lunes en UTC) → viernes 11', '2026-12-14T05:30:00.000Z', { today: '2026-12-13', lastBusinessDay: '2026-12-11' }]
  ])('%s', (_label, now, lookup) => {
    expect(portfolioLookupOf({ now: new Date(now) })).toStrictEqual(lookup);
  });

  it('lunes 14/12 agregado por WD como inhábil → cuenta como festivo: viernes 11; el martes 15, él mismo', () => {
    setCalendarOverrides({ overrides: [{ day: '2026-12-14', kind: 'AGREGAR' }] });
    expect(portfolioLookupOf({ now: new Date('2026-12-14T12:00:00-06:00') }).lastBusinessDay).toBe('2026-12-11');
    expect(portfolioLookupOf({ now: new Date('2026-12-15T12:00:00-06:00') }).lastBusinessDay).toBe('2026-12-15');
  });
});

describe('toPortfolioRowDto · días hábiles de atraso y "Actualizar monto" (spec-50 E4)', () => {
  afterEach(() => {
    setCalendarOverrides({ overrides: [] });
  });

  it.each([
    { label: 'pago el viernes 11, sábado 12 → sigue en "Hoy"', dueDay: '2026-12-11', tab: 'today', today: '2026-12-12', state: { lateDays: 0, needsAmountUpdate: false } },
    { label: 'pago el viernes 11, domingo 13 → sigue en "Hoy"', dueDay: '2026-12-11', tab: 'today', today: '2026-12-13', state: { lateDays: 0, needsAmountUpdate: false } },
    { label: 'pago el viernes 11, lunes 14 → 1 día hábil', dueDay: '2026-12-11', tab: 'late', today: '2026-12-14', state: { lateDays: 1, needsAmountUpdate: true } },
    { label: 'pago el viernes 11, martes 15 → 2 días hábiles', dueDay: '2026-12-11', tab: 'late', today: '2026-12-15', state: { lateDays: 2, needsAmountUpdate: true } },
    { label: 'pago el sábado 5, domingo 6 → sigue en "Hoy"', dueDay: '2026-12-05', tab: 'today', today: '2026-12-06', state: { lateDays: 0, needsAmountUpdate: false } },
    { label: 'pago el sábado 5, lunes 7 → 1 día hábil', dueDay: '2026-12-05', tab: 'late', today: '2026-12-07', state: { lateDays: 1, needsAmountUpdate: true } },
    { label: 'pago el viernes 13/03/2026, lunes 16 festivo → sigue en "Hoy"', dueDay: '2026-03-13', tab: 'today', today: '2026-03-16', state: { lateDays: 0, needsAmountUpdate: false } },
    { label: 'pago el viernes 13/03/2026, martes 17 → 1 día hábil', dueDay: '2026-03-13', tab: 'late', today: '2026-03-17', state: { lateDays: 1, needsAmountUpdate: true } }
  ] as const)('$label', ({ dueDay, tab, today, state }) => {
    expect(toPortfolioRowDto({ row: rowAt({ dueDay, tab }), today, pendingProofs: 0 })).toMatchObject({ tab, ...state });
  });

  it('pago el viernes 11 con el lunes 14 agregado por WD → el martes 15 lleva 1 día hábil', () => {
    setCalendarOverrides({ overrides: [{ day: '2026-12-14', kind: 'AGREGAR' }] });
    expect(toPortfolioRowDto({ row: rowAt({ dueDay: '2026-12-11', tab: 'late' }), today: '2026-12-15', pendingProofs: 0 }).lateDays).toBe(1);
  });
});

// spec-40 (punto 3 y decisión 4): el último recordatorio de la Cartera en la tarjeta: su estatus y cuándo, o el code y
// el título de Meta si no se entregó; el detalle de Meta nunca sale al panel.
// spec-42 (punto 3, adición de la racha y Bordes 5): el renglón lleva su avance tal cual lo derivó la cartera ("Pago
// X de Y · faltan $Z" lo arma el panel) y la racha del único perfil del piloto (null si no hay uno solo).
describe('toPortfolioRowDto · avance y racha (spec-42)', () => {
  it('con avance y un perfil → el avance tal cual y su racha (también 0)', () => {
    const progress = { totalPayments: 8, paymentsMade: 5, remainingPayments: 3, balance: 1200 };
    const row = { ...rowAt({ dueDay: '2026-12-09', tab: 'current' }), progress, streak: 0 };
    expect(toPortfolioRowDto({ row, today: TODAY, pendingProofs: 0 })).toMatchObject({ progress, streak: 0 });
  });

  it('sin avance ni perfil único → null y null', () => {
    expect(toPortfolioRowDto({ row: rowAt({ dueDay: '2026-12-09', tab: 'current' }), today: TODAY, pendingProofs: 0 })).toMatchObject({ progress: null, streak: null });
  });
});

describe('toLastReminderDto · el estado del último recordatorio', () => {
  const SENT_AT = new Date('2026-12-07T15:00:00.000Z');

  it.each(['sent', 'delivered', 'read'] as const)('%s → su estatus y la fecha (ISO), sin error', (status) => {
    expect(toLastReminderDto({ reminder: { status, deliveryError: null, createdAt: SENT_AT } })).toStrictEqual({
      status, at: '2026-12-07T15:00:00.000Z', error: null
    });
  });

  it('failed → el code y el título de Meta, sin el detalle', () => {
    const deliveryError = { code: 131026, title: 'Message undeliverable', details: 'Receiver is incapable of receiving this message' };
    expect(toLastReminderDto({ reminder: { status: 'failed', deliveryError, createdAt: SENT_AT } })).toStrictEqual({
      status: 'failed', at: '2026-12-07T15:00:00.000Z', error: { code: 131026, title: 'Message undeliverable' }
    });
  });

  // spec-40 punto 10 (los bordes de la tarjeta): un failed sin error legible y uno viejo sin estatus.
  it.each([
    { label: 'failed sin error legible', reminder: { status: 'failed' as const, deliveryError: null }, expected: { status: 'failed', error: null } },
    { label: 'sin estatus', reminder: { status: null, deliveryError: null }, expected: { status: null, error: null } }
  ])('$label → $expected', ({ reminder, expected }) => {
    expect(toLastReminderDto({ reminder: { ...reminder, createdAt: SENT_AT } })).toStrictEqual({ ...expected, at: '2026-12-07T15:00:00.000Z' });
  });

  it('nunca se le mandó uno → null', () => {
    expect(toLastReminderDto({ reminder: null })).toBeNull();
  });
});

describe('toPortfolioPage / toPortfolioPageDto', () => {
  // spec-37 (cambio declarado): la página lleva los conteos de comprobantes por revisar, leídos aparte una sola vez.
  it('sin resultado del aggregate → página vacía, con los conteos de comprobantes tal cual', () => {
    const proofCounts = { byCredit: new Map(), portfolioTotal: 0, unlinkedTotal: 3 };
    expect(toPortfolioPage({ facet: undefined, proofCounts })).toStrictEqual({ items: [], total: 0, tabCounts: [], latePending: 0, renewalCount: 0, proofCounts }); // spec-42: + renewalCount
  });

  it('la página: conteos de las 3 pestañas (0 si no vinieron), lo pendiente redondeado y los comprobantes por revisar', () => {
    const query = { tab: 'late' as const, q: '', page: 2, pageSize: 10, skip: 10, withProofs: false };
    const proofCounts = { byCredit: new Map([['000123', 2], ['000456', 1]]), portfolioTotal: 3, unlinkedTotal: 4 };
    const page = { items: [rowAt({ dueDay: '2026-12-07', tab: 'late' })], total: 11, tabCounts: [{ _id: 'late' as const, count: 11 }], latePending: 1000.004, renewalCount: 3, proofCounts };
    const dto = toPortfolioPageDto({ query, page, today: TODAY });
    expect(dto).toMatchObject({
      tab: 'late', total: 11, page: 2, pageSize: 10, tabCounts: { today: 0, late: 11, current: 0, renewals: 3 }, latePending: 1000, // spec-42: + Renovaciones (cruzada)
     
      // (a) los totales son de toda la Cartera, no de la página: 000456 no está en la página y cuenta igual.
      pendingProofsTotal: 3, unlinkedPendingProofs: 4
    });
    expect(dto.items.map((item) => [item.numeroCredito, item.pendingProofs])).toStrictEqual([['000123', 2]]);
  });

  // spec-42 (P6): un liquidado tiene la pestaña interna "settled": no cuenta en vence hoy / atrasados / al corriente.
  it('los liquidados ("settled") no cuentan en las pestañas de fecha; Renovaciones va aparte', () => {
    const query = { tab: 'renewals' as const, q: '', page: 1, pageSize: 10, skip: 0, withProofs: false };
    const tabCounts = [{ _id: 'late' as const, count: 2 }, { _id: 'settled' as const, count: 4 }];
    const page = { items: [], total: 0, tabCounts, latePending: 0, renewalCount: 5, proofCounts: { byCredit: new Map(), portfolioTotal: 0, unlinkedTotal: 0 } };
    expect(toPortfolioPageDto({ query, page, today: TODAY }).tabCounts).toStrictEqual({ today: 0, late: 2, current: 0, renewals: 5 });
  });

  it('un renglón sin comprobantes por revisar → 0', () => {
    const query = { tab: 'late' as const, q: '', page: 1, pageSize: 10, skip: 0, withProofs: false };
    const page = { items: [rowAt({ dueDay: '2026-12-07', tab: 'late' })], total: 1, tabCounts: [], latePending: 0, renewalCount: 0, proofCounts: { byCredit: new Map(), portfolioTotal: 0, unlinkedTotal: 0 } };
    expect(toPortfolioPageDto({ query, page, today: TODAY }).items.map((item) => item.pendingProofs)).toStrictEqual([0]);
  });
});

describe('toReminderFields · los datos del recordatorio', () => {
  it('nombre, fecha en español, monto que toca (el actualizado), CLABE y referencia', () => {
    const credit = { numeroCredito: '000123', nombre: 'Ana Ruiz', clabe: '012345678901234567', referencia: 'REF-0042', activo: true, _id: new Types.ObjectId() };
    const payment = rowAt({ dueDay: '2026-12-07', tab: 'late', overrides: { currentAmount: 1250 } });
    expect(toReminderFields({ credit, payment })).toStrictEqual({
      nombre: 'Ana Ruiz', fecha: 'lunes 7 de diciembre', monto: '1,250', clabe: '012345678901234567', referencia: 'REF-0042'
    });
  });
});

describe('entradas con Zod → 400', () => {
  it('consulta válida: pestaña, búsqueda recortada y página', () => {
    expect(toPortfolioQuery({ query: { tab: 'today', q: '  Ana ', page: '2', pageSize: '10' } })).toMatchObject({ tab: 'today', q: 'Ana', page: 2, pageSize: 10 });
  });

  it.each([{}, { tab: 'todas' }, { tab: 'late', q: 'a'.repeat(101) }])('consulta %j → 400', (query) => {
    expect(() => toPortfolioQuery({ query })).toThrow(INVALID);
  });

  // spec-21: de 4 a 10 dígitos (bordes 4 y 10).
  it.each([['CR-000123', '000123'], [' 000123 ', '000123'], ['1234', '1234'], ['1234567', '1234567'], ['1234567890', '1234567890']])('número %j → %j (solo dígitos)', (numeroCredito, digits) => {
    expect(toPortfolioCreditNumber({ params: { numeroCredito } })).toBe(digits);
  });

  // spec-18 "Bordes de Tests" (1): el número de la ruta se valida con la regla del crédito (6 dígitos, §6).
  // spec-21 "Inventario": fuera del rango 4–10 (3 y 11, literales) o sin dígitos → 400.
  it.each(['', 'abc', '123', '12345678901', '1'.repeat(21)])('número %j → 400', (numeroCredito) => {
    expect(() => toPortfolioCreditNumber({ params: { numeroCredito } })).toThrow(INVALID);
  });

  it('cuerpos válidos → solo sus campos (whitelist)', () => {
    const extra = { username: 'otro', numeroCredito: '9' };
    expect(toPhysicalPaymentBody({ body: { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 750, ...extra } })).toStrictEqual({ dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 750 });
    expect(toAmountUpdateBody({ body: { dueDay: '2026-12-07', amount: 1_000_000, ...extra } })).toStrictEqual({ dueDay: '2026-12-07', amount: 1_000_000 });
    expect(toPortfolioReminderBody({ body: { dueDay: '2026-12-07' } })).toStrictEqual({ dueDay: '2026-12-07' });
  });

  // spec-50 E2 (cambio declarado): el cuerpo del recordatorio es estricto; el beneficio sale de lo guardado del crédito.
  it.each([
    { label: 'una llave de más', body: { dueDay: '2026-12-07', username: 'otro' } },
    { label: 'el beneficio', body: { dueDay: '2026-12-07', benefit: 'un monto más alto para tu próximo crédito' } }
  ])('recordatorio con $label → 400', ({ body }) => {
    expect(() => toPortfolioReminderBody({ body })).toThrow(INVALID);
  });

  it.each([
    { dueDay: '2026-12-07', amount: 0 },
    { dueDay: '2026-12-07', amount: 1_000_001 },
    { dueDay: '2026-02-31', amount: 10 },
    { amount: 10 },
    'texto'
  ])('monto %j → 400', (body) => {
    expect(() => toAmountUpdateBody({ body })).toThrow(INVALID);
  });
});
