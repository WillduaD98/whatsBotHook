// renewalHook.service (spec-55 E2): qué le falta al gancho de un crédito (`readHookReadiness`) y a qué créditos les toca
// hoy (`readHookTargets`), con la frontera falsa de setup/clientes.setup.ts (Credit, ClienteCredito, la bitácora de
// helpers/paymentReminderLogStore.ts y uploads en un tmp dir, donde viven las imágenes de los niveles) y CreditPayment
// (helpers/creditPaymentMocks.ts). Esperados del spec ("Inventario de E2" y "Respuestas de WD para E2"):
// - sin crédito activo o límite 0 → nada (no va al reporte); sin teléfono → SIN_TELEFONO; sin perfil del piloto →
//   FALTAN_DATOS ["racha"]; sin la imagen de SU nivel (sin respaldo) → FALTA_IMAGEN_NIVEL con el nivel; si no, listo:
//   prox_credito_gancho con nombre, racha, nivel y límite;
// - le toca: lo dispara, crédito activo, sin atraso en ningún crédito de su teléfono y sin su gancho ya apartado.
import fs from 'fs';
import path from 'path';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { readHookReadiness, readHookTargets } from '../services/renewalHook.service.js';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import { clienteMocks as m, tmpUploads, withCatalog } from './helpers/clienteModuleMocks.js';
import { givenReminderLogRow } from './helpers/paymentReminderLogStore.js';
import { CREDIT, PILOTO } from './helpers/pilotoFixtures.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-16T15:00:00.000Z');
const TODAY = '2026-12-16';
const LEVELS_DIR = path.join(tmpUploads.uploadsPath, 'piloto', 'niveles');
/** El pago vigente del crédito 000123 en su último pago (10 de 10, hecho 9). */
const LAST_PAYMENT: CreditPaymentLean = {
  _id: new Types.ObjectId(), numeroCredito: '000123', revision: 0, scheduledDay: '2026-12-18', dueDay: '2026-12-18', originalAmount: 900,
  currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
  streakEffects: [], progressBase: { totalPayments: 10, paymentsMade: 9, balance: 900, loadedAt: new Date('2026-12-01T12:00:00.000Z') },
  settledAt: null, updatedAt: NOW
};
const TARGET = { key: { numeroCredito: '000123', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION', day: TODAY }, payment: LAST_PAYMENT } as const;

/** Deja en disco la imagen del nivel 2 (el del perfil del piloto). */
function givenLevel2Image(): void {
  fs.mkdirSync(LEVELS_DIR, { recursive: true });
  fs.writeFileSync(path.join(LEVELS_DIR, 'nivel-2.png'), Buffer.from('cofre'));
}

beforeEach(() => {
  resetCreditPaymentDb();
  fs.rmSync(LEVELS_DIR, { recursive: true, force: true });
  withCatalog({ clientes: [PILOTO], credits: [{ ...CREDIT, waId: PILOTO.waId }] });
});

describe('readHookReadiness · qué le falta al gancho', () => {
  it('con todo → listo: prox_credito_gancho con nombre, racha, nivel y límite', async () => {
    givenLevel2Image();
    expect(await readHookReadiness({ target: TARGET, now: NOW })).toStrictEqual({
      kind: 'READY', waId: PILOTO.waId,
      prepared: { kind: 'PILOTO', message: { waId: PILOTO.waId, numeroCredito: '000123', client: { name: 'RUIZ LOPEZ ANA MARIA', streak: 4, level: 2, limit: 8000 }, template: { name: 'prox_credito_gancho' } } }
    });
  });

  it('sin la imagen de su nivel (2), aunque el 1 tenga → FALTA_IMAGEN_NIVEL con level 2', async () => {
    fs.mkdirSync(LEVELS_DIR, { recursive: true });
    fs.writeFileSync(path.join(LEVELS_DIR, 'nivel-1.png'), Buffer.from('cofre'));
    expect(await readHookReadiness({ target: TARGET, now: NOW })).toStrictEqual({
      kind: 'NOT_READY', reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], waId: PILOTO.waId, level: 2
    });
  });

  it('sin perfil del piloto → FALTAN_DATOS ["racha"]', async () => {
    givenLevel2Image();
    withCatalog({ clientes: [], credits: [{ ...CREDIT, waId: PILOTO.waId }] });
    expect(await readHookReadiness({ target: TARGET, now: NOW })).toStrictEqual({ kind: 'NOT_READY', reason: 'FALTAN_DATOS', missingFields: ['racha'], waId: PILOTO.waId });
  });

  it('sin teléfono en el crédito → SIN_TELEFONO', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    expect(await readHookReadiness({ target: TARGET, now: NOW })).toStrictEqual({ kind: 'NOT_READY', reason: 'SIN_TELEFONO', missingFields: [], waId: null });
  });

  it.each([
    ['límite 0', () => withCatalog({ clientes: [{ ...PILOTO, limite: 0 }], credits: [{ ...CREDIT, waId: PILOTO.waId }] })],
    ['sin crédito activo', () => withCatalog({ clientes: [PILOTO], credits: [{ ...CREDIT, waId: PILOTO.waId, activo: false }] })]
  ])('%s → nada (no va al reporte)', async (_label, given) => {
    givenLevel2Image();
    given();
    expect(await readHookReadiness({ target: TARGET, now: NOW })).toStrictEqual({ kind: 'SKIP' });
  });
});

describe('readHookTargets · a quién le toca hoy', () => {
  beforeEach(() => {
    m.creditPhonesLean.mockClear();
    m.creditPhonesLean.mockResolvedValue([{ numeroCredito: '000123', waId: PILOTO.waId }]);
  });

  it('lo dispara, activo, sin atraso y sin gancho → su clave de hoy', async () => {
    expect((await readHookTargets({ payments: [LAST_PAYMENT], rows: [], today: TODAY, now: NOW })).map((target) => target.key)).toStrictEqual([TARGET.key]);
  });

  it('ya tiene su gancho apartado (ENVIADO otro día) → no', async () => {
    givenReminderLogRow({ row: { ...TARGET.key, day: '2026-12-14', status: 'ENVIADO', hookOnceKey: '000123' } });
    expect(await readHookTargets({ payments: [LAST_PAYMENT], rows: [], today: TODAY, now: NOW })).toStrictEqual([]);
  });

  it('su teléfono tiene un pago en "Atrasados" (otro crédito) → no', async () => {
    m.creditDistinct.mockResolvedValue(['000999']);
    db.aggregate.mockResolvedValue([{ numeroCredito: '000999', tab: 'late', waId: PILOTO.waId }]);
    expect(await readHookTargets({ payments: [LAST_PAYMENT], rows: [], today: TODAY, now: NOW })).toStrictEqual([]);
  });

  it('nadie lo dispara → [] sin leer créditos', async () => {
    const notDue = { ...LAST_PAYMENT, progressBase: { totalPayments: 10, paymentsMade: 5, balance: 4500, loadedAt: NOW } };
    expect(await readHookTargets({ payments: [notDue], rows: [], today: TODAY, now: NOW })).toStrictEqual([]);
    expect(m.creditPhonesLean).not.toHaveBeenCalled();
  });
});
