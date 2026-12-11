// Escrituras de la cartera (services/creditPayment.service.ts, spec-18 B1): la concurrencia optimista, el pago de cada
// fila del CSV, el "Pago físico" y "Actualizar monto". Frontera falsa: el modelo CreditPayment (helpers/creditPaymentStore.ts,
// con la semántica de Mongo); service y mappers corren reales. Los comprobantes van en creditPaymentProof.service.test.ts.
// Esperados desde spec-18:
// - Inventario B1: operaciones atómicas condicionadas (§12) y al `dueDay` visto (409 si cambió); 3 intentos (literal, §4).
// - Regla 1 y decisión 1: "el CSV manda"; con la misma fecha se conservan los aplicados, se pisa el monto original y el
//   actualizado vuelve a null (si ya queda cubierto, se cierra); con otra fecha, el pago abierto pasa al historial
//   (`closedBy: CSV`) y se abre uno con la fecha y el monto del CSV, tal cual (la fecha del CSV se respeta).
// - Regla 2 y segunda tanda: al cubrirse, el siguiente pago es su día normal + 7 con el mismo monto original.
// - Regla 5: "Actualizar monto" guarda quién, cuándo, de cuánto a cuánto, y el día de hoy en México (quita el aviso).
// - "Aprobación" y "Quién validó": cada pago aplicado guarda quién (el usuario que recibe el service) y cuándo.
// - Regla 4: "Pago físico" lleva su fecha de pago; a tiempo si es a más tardar el día que tocaba.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera falsa (CreditPayment, ClienteCredito y node-cron): setup/cartera.setup.ts (proyecto vitest "cartera", spec-33).
import * as store from './helpers/creditPaymentStore.js';

import { changeAmountDue, mutateCreditPayment, registerPhysicalPayment, writeCsvPayments } from '../services/creditPayment.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const { creditPaymentDb: db, givenCreditPayment, storedPayment, bumpRevision } = store;
const NUMERO = '000123';
const NOW = new Date('2026-12-08T18:00:00.000Z');
/** Pago abierto del lunes 07/12/2026 por $750, sin nada aplicado. */
const OPEN = {
  scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, amountUpdatedDay: null,
  appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [],
  // spec-42: sin avance cargado ni liquidado.
  progressBase: null, settledAt: null
};
const PHYSICAL_300 = { kind: 'PHYSICAL' as const, proofId: null, amount: 300, paidOn: '2026-12-07', onTime: true, by: 'ana', at: NOW };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('mutateCreditPayment · concurrencia optimista', () => {
  it('guarda solo si nadie lo cambió: filtro { _id, revision }, $set del estado nuevo y $inc de revision', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    const savedId = storedPayment({ numeroCredito: NUMERO })?._id;
    const outcome = await mutateCreditPayment({ numeroCredito: NUMERO, mutate: (state) => ({ ...state, appliedTotal: 100 }) });
    expect(db.findOneAndUpdate.mock.calls).toStrictEqual([[
      { _id: savedId, revision: 0 },
      // spec-42 (cambio declarado): la escritura guarda también el avance derivado (null sin avance cargado).
      { $set: { ...OPEN, appliedTotal: 100, progress: null }, $inc: { revision: 1 } },
      { returnDocument: 'after' }
    ]]);
    expect(outcome).toMatchObject({ kind: 'SAVED', payment: { appliedTotal: 100, revision: 1 } });
  });

  it('alguien lo cambió entre la lectura y la escritura → vuelve a leer y recalcula', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    db.beforeWrite.mockImplementationOnce(() => bumpRevision({ numeroCredito: NUMERO }));
    const outcome = await mutateCreditPayment({ numeroCredito: NUMERO, mutate: (state) => ({ ...state, appliedTotal: state.appliedTotal + 100 }) });
    expect([db.findOne.mock.calls.length, outcome.kind, storedPayment({ numeroCredito: NUMERO })?.appliedTotal]).toStrictEqual([2, 'SAVED', 100]);
  });

  it('cambia en cada uno de los 3 intentos → lanza (falla nuestra, §9)', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    db.beforeWrite.mockImplementation(() => bumpRevision({ numeroCredito: NUMERO }));
    await expect(mutateCreditPayment({ numeroCredito: NUMERO, mutate: (state) => state })).rejects.toThrow();
    expect(db.findOne).toHaveBeenCalledTimes(3);
  });

  it('sin cartera → NOT_FOUND, sin escribir', async () => {
    expect(await mutateCreditPayment({ numeroCredito: NUMERO, mutate: (state) => state })).toStrictEqual({ kind: 'NOT_FOUND' });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('el pago ya no es el que vio el panel → DUE_DAY_CHANGED, sin escribir', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    const outcome = await mutateCreditPayment({ numeroCredito: NUMERO, expectedDueDay: '2026-11-30', mutate: (state) => state });
    expect(outcome).toStrictEqual({ kind: 'DUE_DAY_CHANGED' });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  // spec-41 (cambio declarado): una transición que no cambia nada ya no es SAVED sino UNCHANGED (mismo pago leído).
  it('la transición no cambia nada (null) → UNCHANGED con lo leído, sin escribir', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    expect(await mutateCreditPayment({ numeroCredito: NUMERO, mutate: () => null })).toMatchObject({ kind: 'UNCHANGED', payment: { revision: 0 } });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('writeCsvPayments · "el CSV manda"', () => {
  // spec-42: la fila del CSV trae su avance (null sin las columnas).
  const ROW = { numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-07', amount: 800, progress: null };
  /** spec-41 (cambio declarado): el resultado es { errores, keptCoveredPayments } (antes, solo los errores). */
  const NO_ERRORS = { errores: [], keptCoveredPayments: 0, keptProgress: 0 };

  it('crédito sin cartera → se crea con el día y el monto del CSV, nada aplicado', async () => {
    expect(await writeCsvPayments({ payments: [ROW] })).toStrictEqual(NO_ERRORS);
    expect(db.create.mock.calls).toStrictEqual([[{ numeroCredito: NUMERO, ...OPEN, originalAmount: 800, progress: null }]]); // spec-42: + progress
  });

  it('la misma fecha → conserva lo aplicado, pisa el monto original y el actualizado vuelve a null', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, currentAmount: 900, amountUpdatedDay: '2026-12-08', appliedTotal: 300, applications: [PHYSICAL_300] } });
    await writeCsvPayments({ payments: [ROW] });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({
      dueDay: '2026-12-07', originalAmount: 800, currentAmount: null, amountUpdatedDay: null, appliedTotal: 300, applications: [PHYSICAL_300], history: []
    });
  });

  it('la misma fecha y lo aplicado ya cubre el monto nuevo → se cierra y se abre el siguiente (+7)', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, appliedTotal: 800, applications: [{ ...PHYSICAL_300, amount: 800 }] } });
    await writeCsvPayments({ payments: [{ ...ROW, amount: 750 }] });
    const saved = storedPayment({ numeroCredito: NUMERO });
    expect(saved).toMatchObject({ scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750, appliedTotal: 0, applications: [] });
    expect(saved?.history).toMatchObject([{ dueDay: '2026-12-07', originalAmount: 750, appliedTotal: 800, closedBy: 'PAYMENT', closedAt: NOW }]);
  });

  // spec-50 E2: "Con acuerdo" y el beneficio viven fuera del estado del pago: la recarga del CSV no los toca.
  it.each([
    { label: 'la misma fecha', dueDay: '2026-12-07' },
    { label: 'otra fecha', dueDay: '2026-12-14' }
  ])('$label → las preferencias del recordatorio se quedan como estaban', async ({ dueDay }) => {
    const reminderPrefs = { withAgreement: { by: 'ana', at: NOW }, benefit: 'un monto más alto para tu próximo crédito' } as const;
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN, reminderPrefs });
    await writeCsvPayments({ payments: [{ ...ROW, dueDay }] });
    expect(storedPayment({ numeroCredito: NUMERO })?.reminderPrefs).toStrictEqual(reminderPrefs);
    const written = db.findOneAndUpdate.mock.calls.flatMap(([, update]) => Object.keys(update.$set));
    expect(written.filter((key) => key.startsWith('reminderPrefs'))).toStrictEqual([]);
  });

  it('otra fecha → el pago abierto pasa al historial (CSV) y se abre el del CSV; se quita el faltante', async () => {
    const shortfall = { dueDay: '2026-11-30', amount: 200 };
    givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, appliedTotal: 300, applications: [PHYSICAL_300], shortfall } });
    await writeCsvPayments({ payments: [{ ...ROW, dueDay: '2026-12-14' }] });
    const saved = storedPayment({ numeroCredito: NUMERO });
    expect(saved).toMatchObject({ scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 800, appliedTotal: 0, applications: [], shortfall: null });
    expect(saved?.history).toStrictEqual([{
      dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, appliedTotal: 300, applications: [PHYSICAL_300], amountChanges: [], closedAt: NOW, closedBy: 'CSV', streakEffects: []
    }]);
  });

  it('la fecha del CSV cae en festivo (lun 16/11/2026) → se respeta tal cual', async () => {
    await writeCsvPayments({ payments: [{ ...ROW, dueDay: '2026-11-16' }] });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ scheduledDay: '2026-11-16', dueDay: '2026-11-16' });
  });

  it('otro proceso lo creó entre la lectura y el create (11000) → vuelve a intentar sobre el creado', async () => {
    db.create.mockImplementationOnce(() => {
      givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, dueDay: '2026-11-30', scheduledDay: '2026-11-30' } });
      return Promise.reject(Object.assign(new Error('E11000'), { code: 11000 }));
    });
    expect(await writeCsvPayments({ payments: [ROW] })).toStrictEqual(NO_ERRORS);
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-07', originalAmount: 800, history: [{ dueDay: '2026-11-30', closedBy: 'CSV' }] });
  });

  // Sin fuente escrita, fijado como está hoy: el texto del motivo y que el warn solo lleva cuántos.
  it('falla al escribir una fila → esa fila sale en el reporte con su motivo; las demás se escriben; warn sin datos', async () => {
    db.findOne.mockImplementationOnce(() => ({ lean: () => Promise.reject(new Error('Mongo caído')) }));
    const result = await writeCsvPayments({ payments: [{ ...ROW, fila: 3 }, { ...ROW, numeroCredito: '000456', fila: 4 }] });
    expect(result).toStrictEqual({ errores: [{ fila: 3, motivo: 'No se pudo cargar la fecha y el monto; vuelve a subir el CSV' }], keptCoveredPayments: 0, keptProgress: 0 });
    expect(storedPayment({ numeroCredito: '000456' })).toMatchObject({ dueDay: '2026-12-07' });
    const lines = loggedLinesAt({ level: 'warn' });
    expect(lines).toMatchObject([{ module: 'creditPayment', count: 1 }]);
    expect(JSON.stringify(lines)).not.toContain(NUMERO);
  });
});

describe('registerPhysicalPayment · "Pago físico"', () => {
  const INPUT = { numeroCredito: NUMERO, dueDay: '2026-12-07', paidOn: '2026-12-07', amount: 300, username: 'ana' };

  it('parcial → se aplica con quién y cuándo; el pago sigue abierto', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    expect((await registerPhysicalPayment(INPUT)).kind).toBe('SAVED');
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-07', appliedTotal: 300, applications: [PHYSICAL_300] });
  });

  it('pagado un día después y completo → no a tiempo; se cierra y se abre el siguiente con el mismo monto', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await registerPhysicalPayment({ ...INPUT, paidOn: '2026-12-08', amount: 750 });
    const saved = storedPayment({ numeroCredito: NUMERO });
    expect(saved).toMatchObject({ dueDay: '2026-12-14', originalAmount: 750, appliedTotal: 0 });
    expect(saved?.history[0]?.applications).toStrictEqual([{ ...PHYSICAL_300, amount: 750, paidOn: '2026-12-08', onTime: false }]);
  });

  it.each([
    ['el pago ya no es el que vio el panel', '2026-11-30', { kind: 'DUE_DAY_CHANGED' }],
    ['sin cartera', '2026-12-07', { kind: 'NOT_FOUND' }]
  ])('%s → %j, sin escribir', async (label, dueDay, outcome) => {
    if (label !== 'sin cartera') givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    expect(await registerPhysicalPayment({ ...INPUT, dueDay })).toStrictEqual(outcome);
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('changeAmountDue · "Actualizar monto"', () => {
  const INPUT = { numeroCredito: NUMERO, dueDay: '2026-12-07', amount: 900, username: 'ana' };

  it('guarda el monto nuevo, quién, cuándo, de cuánto a cuánto y el día de hoy en México', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await changeAmountDue(INPUT);
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({
      currentAmount: 900, amountUpdatedDay: '2026-12-08', amountChanges: [{ by: 'ana', at: NOW, from: 750, to: 900 }]
    });
  });

  it('a las 23:30 de México (05:30 UTC del día siguiente) → el día de hoy es el de México', async () => {
    vi.setSystemTime(new Date('2026-12-09T05:30:00.000Z'));
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await changeAmountDue(INPUT);
    expect(storedPayment({ numeroCredito: NUMERO })?.amountUpdatedDay).toBe('2026-12-08');
  });

  it('un segundo cambio → de cuánto es el monto actualizado anterior', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, currentAmount: 900, amountChanges: [{ by: 'ana', at: NOW, from: 750, to: 900 }] } });
    await changeAmountDue({ ...INPUT, amount: 1000, username: 'luis' });
    expect(storedPayment({ numeroCredito: NUMERO })?.amountChanges.at(-1)).toStrictEqual({ by: 'luis', at: NOW, from: 900, to: 1000 });
  });

  it('el pago ya no es el que vio el panel → DUE_DAY_CHANGED, sin escribir', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    expect(await changeAmountDue({ ...INPUT, dueDay: '2026-11-30' })).toStrictEqual({ kind: 'DUE_DAY_CHANGED' });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
