// Barrido de la racha (services/creditStreakSweep.service.ts, spec-33), sobre la frontera falsa de setup/cartera.setup.ts
// (CreditPayment, ClienteCredito y node-cron: el tic se corre a mano). Esperados desde spec-33 y las decisiones de WD:
// - "es automático": el pago sin cubrir se reinicia a 0 al empezar el TERCER día hábil (WD, opción C), una sola vez;
// - solo pagos con día de pago desde la fecha de arranque (2026-12-09, "desde hoy lo subimos"); los anteriores no;
// - cubrirlo después del reinicio deja la racha en 1 (primer pago de una racha nueva);
// - cada 30 minutos (STREAK_SWEEP_EVERY_MINUTES, literal); el log solo lleva conteos.
// - spec-56 E1b-1: con la marca de carga de créditos vigente se salta la pasada completa; vencida (justo ahora), corre.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerPhysicalPayment } from '../services/creditPayment.service.js';
import { isCreditStreakSweepRunning, startCreditStreakSweep } from '../services/creditStreakSweep.service.js';
import { sweepBoundary } from './helpers/asesorSweepMocks.js';
import { givenStreakProfile, streakProfileDb, streaksOf } from './helpers/clienteCreditoStreakStore.js';
import { givenCreditPayment, storedPayment } from './helpers/creditPaymentStore.js';
import { openOn } from './helpers/creditStreakFixtures.js';
import type { SweepTickInput } from './helpers/creditPaymentTest.types.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import { givenSystemFlag } from './helpers/systemFlagStore.js';

const NUMERO = '000123';
const OLD_NUMERO = '000456';

/** Programa el barrido y corre un tic a esa hora (el callback que recibió node-cron). */
async function tickAt(input: SweepTickInput): Promise<void> {
  vi.setSystemTime(new Date(input.now));
  const [[, tick] = []] = sweepBoundary.schedule.mock.calls;
  await tick?.();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  givenCreditPayment({ numeroCredito: NUMERO, state: openOn({ dueDay: '2026-12-14' }) });
  givenStreakProfile({ numeroCredito: NUMERO, racha: 4 });
  startCreditStreakSweep();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('startCreditStreakSweep · reinicio automático', () => {
  it('se programa cada 30 minutos, sin pasada al arrancar', () => {
    expect(sweepBoundary.schedule).toHaveBeenCalledWith('*/30 * * * *', expect.any(Function));
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([4]);
  });

  it('lun 14 sin cubrir: el mié 16 (2 hábiles) no reinicia; el jue 17 (3) sí → racha 0, una sola vez', async () => {
    await tickAt({ now: '2026-12-16T18:00:00.000Z' });
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([4]);
    await tickAt({ now: '2026-12-17T18:00:00.000Z' });
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([0]);
    // El siguiente tic ya no lo encuentra: un solo RESET y nada que revisar (sin log).
    await tickAt({ now: '2026-12-17T18:30:00.000Z' });
    expect(storedPayment({ numeroCredito: NUMERO })?.streakEffects?.map((effect) => effect.change)).toStrictEqual(['RESET']);
    expect(loggedInfoLines()).toStrictEqual([
      { level: 'info', time: '2026-12-17T18:00:00.000Z', module: 'credit-streak-sweep', message: 'Barrido de la racha', retried: 0, reviewed: 1 }
    ]);
  });

  it('pago de antes de la fecha de arranque (lun 07/12) → no se reinicia', async () => {
    givenCreditPayment({ numeroCredito: OLD_NUMERO, state: openOn({ dueDay: '2026-12-07' }) });
    givenStreakProfile({ numeroCredito: OLD_NUMERO, racha: 3 });
    await tickAt({ now: '2026-12-11T18:00:00.000Z' });
    expect([streaksOf({ numeroCredito: OLD_NUMERO }), storedPayment({ numeroCredito: OLD_NUMERO })?.streakEffects]).toStrictEqual([[3], []]);
  });

  it('se cubre después del reinicio → la racha queda en 1', async () => {
    await tickAt({ now: '2026-12-17T18:00:00.000Z' });
    await registerPhysicalPayment({ numeroCredito: NUMERO, dueDay: '2026-12-14', paidOn: '2026-12-17', amount: 750, username: 'ana' });
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([1]);
  });
});

describe('startCreditStreakSweep · la marca de carga de créditos en curso (spec-56 E1b-1)', () => {
  it.each([
    { label: 'vigente el jue 17 → se salta la pasada: no reinicia ni deja log', expiresAt: '2026-12-17T18:10:00.000Z', streaks: [4], logs: 0 },
    { label: 'vencida justo ahora → corre normal y reinicia', expiresAt: '2026-12-17T18:00:00.000Z', streaks: [0], logs: 1 }
  ])('$label', async ({ expiresAt, streaks, logs }) => {
    givenSystemFlag({ flag: { key: 'CREDITS_UPLOAD', ownerId: 'carga', expiresAt: new Date(expiresAt) } });
    await tickAt({ now: '2026-12-17T18:00:00.000Z' });
    expect([streaksOf({ numeroCredito: NUMERO }), loggedInfoLines().length]).toStrictEqual([streaks, logs]);
  });

  it('isCreditStreakSweepRunning: true durante la pasada, false al terminar', async () => {
    const during: boolean[] = [];
    streakProfileDb.beforeWrite.mockImplementationOnce(() => void during.push(isCreditStreakSweepRunning()));
    await tickAt({ now: '2026-12-17T18:00:00.000Z' });
    expect([during, isCreditStreakSweepRunning()]).toStrictEqual([[true], false]);
  });
});
