// Comprobantes en la cartera (applyProofReviewSafely, services/creditPayment.service.ts, spec-18 B1). Frontera falsa: el
// modelo CreditPayment (helpers/creditPaymentStore.ts); service y mappers corren reales. Esperados desde spec-18:
// - "Aprobación": al validar, el monto se aplica solo al pago que toca del crédito ligado (por el `numeroCredito` del
//   comprobante o por el teléfono, spec-16); sin crédito ligado no se aplica; un rechazado no aplica nada; si un validado
//   se cambia a rechazado, su monto se resta del pago al que se aplicó.
// - Regla 4 y "Precisiones": a tiempo si LLEGÓ (createdAt) a más tardar las 23:59:59.999 de su fecha, hora de México.
// - Segunda tanda, regla 6: los validados del mismo pago se suman; se cumple al alcanzar lo que toca; el siguiente es su
//   día normal + 7 y, si cae en festivo, el siguiente día hábil ("Motivos exactos" 3: 16/11/2026 → 17/11, luego 23/11).
// - Decisión 3: si el pago ya se cubrió y avanzó, no se reabre: se resta del historial y queda el faltante.
// - Decisión 6 y "Quién validó": si falla la cartera no lanza (el comprobante ya quedó), warn con el id del comprobante,
//   sin PII; el "quién" es el usuario que recibe el service.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Frontera falsa (CreditPayment, ClienteCredito y node-cron): setup/cartera.setup.ts (proyecto vitest "cartera", spec-33).
import * as store from './helpers/creditPaymentStore.js';

import { applyProofReviewSafely } from '../services/creditPayment.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const { creditPaymentDb: db, givenCreditPayment, storedPayment } = store;
const NUMERO = '000123';
const PHONE_NUMERO = '000456';
const WAID = '525512345678';
const NOW = new Date('2026-12-08T18:00:00.000Z');
const PROOF_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60801');
/** Llegó el lunes 07/12/2026 a las 10:00 de México. */
const ARRIVED = new Date('2026-12-07T16:00:00.000Z');
const OPEN = {
  scheduledDay: '2026-12-07', dueDay: '2026-12-07', originalAmount: 750, currentAmount: null, amountUpdatedDay: null,
  appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null, streakEffects: [], progressBase: null, settledAt: null
};
const PENDING_PROOF = { _id: PROOF_ID, waId: WAID, numeroCredito: NUMERO, createdAt: ARRIVED, status: 'pendiente' };
const VALIDATE_300 = { proof: PENDING_PROOF, phoneCreditNumber: null, translations: new Map(), validatedAmount: 300, username: 'ana', now: NOW };
const APPLIED_300 = { kind: 'PROOF', proofId: PROOF_ID.toString(), amount: 300, paidOn: '2026-12-07', onTime: true, by: 'ana', at: NOW };

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('validar → se aplica al pago que toca', () => {
  it('parcial → se suma con quién, cuándo, el día en que llegó y si fue a tiempo; sigue abierto', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely(VALIDATE_300);
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-07', appliedTotal: 300, applications: [APPLIED_300] });
  });

  it.each([
    ['23:59:59.999 de su fecha (hora de México)', '2026-12-08T05:59:59.999Z', '2026-12-07', true],
    ['00:00:00.000 del día siguiente', '2026-12-08T06:00:00.000Z', '2026-12-08', false]
  ])('llegó a las %s → paidOn %j, a tiempo %j', async (_label, createdAt, paidOn, onTime) => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, createdAt: new Date(createdAt) } });
    expect(storedPayment({ numeroCredito: NUMERO })?.applications).toStrictEqual([{ ...APPLIED_300, paidOn, onTime }]);
  });

  it('validarlo otra vez (ya estaba validado) → se aplica una sola vez', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely(VALIDATE_300);
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, status: 'validado' } });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ appliedTotal: 300, applications: [APPLIED_300] });
  });

  it('dos parciales que alcanzan lo que toca → se cumple y se abre el siguiente (+7, mismo monto)', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely(VALIDATE_300);
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, _id: new Types.ObjectId() }, validatedAmount: 450 });
    const saved = storedPayment({ numeroCredito: NUMERO });
    expect(saved).toMatchObject({ scheduledDay: '2026-12-14', dueDay: '2026-12-14', originalAmount: 750, appliedTotal: 0 });
    expect(saved?.history).toMatchObject([{ dueDay: '2026-12-07', appliedTotal: 750, closedBy: 'PAYMENT' }]);
  });

  it('festivo: el siguiente del lun 09/11/2026 es lun 16/11 (festivo) → mar 17/11; y el que sigue vuelve al lun 23/11', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: { ...OPEN, scheduledDay: '2026-11-09', dueDay: '2026-11-09' } });
    await applyProofReviewSafely({ ...VALIDATE_300, validatedAmount: 750 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ scheduledDay: '2026-11-16', dueDay: '2026-11-17' });
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, _id: new Types.ObjectId() }, validatedAmount: 750 });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ scheduledDay: '2026-11-23', dueDay: '2026-11-23' });
  });

  it('el número del comprobante no tiene cartera → se aplica al crédito de su teléfono', async () => {
    givenCreditPayment({ numeroCredito: PHONE_NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, phoneCreditNumber: PHONE_NUMERO });
    expect(storedPayment({ numeroCredito: PHONE_NUMERO })).toMatchObject({ appliedTotal: 300 });
  });

  it('sin crédito ligado con cartera → no se aplica nada; info con el id del comprobante', async () => {
    await applyProofReviewSafely({ ...VALIDATE_300, phoneCreditNumber: PHONE_NUMERO });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
    expect(db.create).not.toHaveBeenCalled();
    const info = vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => JSON.parse(String(chunk)));
    expect(info).toMatchObject([{ module: 'creditPayment', proofId: PROOF_ID.toString() }]);
  });
});

describe('rechazar → no aplica, o resta lo aplicado', () => {
  it('un pendiente que se rechaza → no se escribe nada', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, validatedAmount: null });
    expect(db.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('un validado que se rechaza, con su pago todavía abierto → se resta de ese pago', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely(VALIDATE_300);
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, status: 'validado' }, validatedAmount: null });
    expect(storedPayment({ numeroCredito: NUMERO })).toMatchObject({ dueDay: '2026-12-07', appliedTotal: 0, applications: [], shortfall: null });
  });

  it('un validado que se rechaza después de que su pago se cubrió y avanzó → no se reabre; se resta del historial y queda el faltante', async () => {
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, validatedAmount: 750 });
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, status: 'validado' }, validatedAmount: null });
    const saved = storedPayment({ numeroCredito: NUMERO });
    expect(saved).toMatchObject({ dueDay: '2026-12-14', appliedTotal: 0, shortfall: { dueDay: '2026-12-07', amount: 750 } });
    expect(saved?.history).toMatchObject([{ dueDay: '2026-12-07', appliedTotal: 0, applications: [] }]);
  });

  // "Aprobación": "su monto se resta del pago al que se aplicó". Se aplicó al crédito del teléfono porque el número del
  // comprobante no tenía cartera; después el CSV le creó cartera a ese número.
  it('se aplicó al crédito del teléfono y luego el número del comprobante tuvo cartera → al rechazarlo se resta del del teléfono', async () => {
    givenCreditPayment({ numeroCredito: PHONE_NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, phoneCreditNumber: PHONE_NUMERO });
    givenCreditPayment({ numeroCredito: NUMERO, state: OPEN });
    await applyProofReviewSafely({ ...VALIDATE_300, proof: { ...PENDING_PROOF, status: 'validado' }, phoneCreditNumber: PHONE_NUMERO, validatedAmount: null });
    expect(storedPayment({ numeroCredito: PHONE_NUMERO })).toMatchObject({ appliedTotal: 0, applications: [] });
  });
});

describe('si falla la cartera', () => {
  it('no lanza; warn con el id del comprobante, sin teléfono ni número de crédito', async () => {
    db.findOne.mockImplementation(() => ({ lean: () => Promise.reject(new Error('Mongo caído')) }));
    await expect(applyProofReviewSafely(VALIDATE_300)).resolves.toBeUndefined();
    const lines = loggedLinesAt({ level: 'warn' });
    expect(lines).toMatchObject([{ module: 'creditPayment', proofId: PROOF_ID.toString() }]);
    for (const data of [WAID, NUMERO]) expect(JSON.stringify(lines)).not.toContain(data);
  });
});
