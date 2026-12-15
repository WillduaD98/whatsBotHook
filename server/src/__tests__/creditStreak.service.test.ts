// La racha del perfil del piloto con los pagos de la Cartera (services/creditStreak.service.ts y creditPayment.service.ts,
// spec-33), de punta a punta sobre la frontera falsa de setup/cartera.setup.ts (CreditPayment y ClienteCredito con la
// semántica de Mongo que usan). Esperados desde spec-33 (WD 2026-12-09) y sus decisiones:
// - pagar a tiempo o 1 día hábil tarde suma 1; 2 o más deja la racha en 1; "Actualizar monto" que cubre cuenta; el CSV no;
// - deshacer: +1 → −1 (nunca baja de 0); el pago que dejó la racha en 1 → 0; pero solo si es el último efecto del
//   crédito ("Deshacer un pago viejo", WD: "no deberia de deshacer un pago de la semana 1 en semanas posteriores");
// - la escritura es atómica y por clave: dos aplicaciones a la vez no suman doble (§12);
// - sin perfil del piloto no pasa nada; con perfiles repetidos del mismo crédito se aplica a todos y se avisa sin el número (D3);
// - si falla la racha, el pago ya quedó guardado; se loguea sin datos personales y el barrido lo reintenta.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markAutomaticReset } from '../mappers/creditStreak.mapper.js';
import { applyProofReviewSafely, changeAmountDue, mutateCreditPayment, registerPhysicalPayment, writeCsvPayments } from '../services/creditPayment.service.js';
import { applyPendingStreakEffects, retryPendingStreakEffects } from '../services/creditStreak.service.js';
import { givenStreakCredit, givenStreakProfile, streakProfileDb, streaksOf } from './helpers/clienteCreditoStreakStore.js';
import { givenCreditPayment, storedPayment } from './helpers/creditPaymentStore.js';
import { openOn } from './helpers/creditStreakFixtures.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const NUMERO = '000123';
const NOW = new Date('2026-12-15T18:00:00.000Z');
const PAY_DEC_14 = { numeroCredito: NUMERO, dueDay: '2026-12-14', paidOn: '2026-12-14', amount: 750, username: 'ana' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  givenCreditPayment({ numeroCredito: NUMERO, state: openOn({ dueDay: '2026-12-14' }) });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cubrir un pago cambia la racha del perfil', () => {
  it.each([
    { label: 'a tiempo (lun 14)', paidOn: '2026-12-14', racha: 6 },
    { label: '1 día hábil tarde (mar 15)', paidOn: '2026-12-15', racha: 6 },
    { label: '2 días hábiles tarde (mié 16)', paidOn: '2026-12-16', racha: 1 }
  ])('pago físico $label con racha 5 → racha $racha, y el efecto queda aplicado en la cartera', async ({ paidOn, racha }) => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    expect((await registerPhysicalPayment({ ...PAY_DEC_14, paidOn })).kind).toBe('SAVED');
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([racha]);
    expect(storedPayment({ numeroCredito: NUMERO })?.history[0]?.streakEffects?.map((effect) => effect.appliedAt)).toStrictEqual([NOW]);
  });

  it('"Actualizar monto" que lo deja cubierto → +1', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    await registerPhysicalPayment({ ...PAY_DEC_14, amount: 500 });
    await changeAmountDue({ numeroCredito: NUMERO, dueDay: '2026-12-14', amount: 500, username: 'ana' });
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([6]);
  });

  it('el CSV lo deja cubierto (misma fecha) → la racha no cambia', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    await registerPhysicalPayment({ ...PAY_DEC_14, amount: 500 });
    expect(await writeCsvPayments({ payments: [{ numeroCredito: NUMERO, fila: 2, dueDay: '2026-12-14', amount: 500, progress: null }] })).toStrictEqual({ errores: [], keptCoveredPayments: 0, keptProgress: 0 }); // spec-41/42: el resultado de la carga
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([5]);
  });

  it('sin perfil del piloto → no pasa nada (y el pago se guarda igual)', async () => {
    expect((await registerPhysicalPayment(PAY_DEC_14)).kind).toBe('SAVED');
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([]);
  });

  it('dos perfiles con el mismo crédito → +1 a los dos y un aviso sin el número de crédito', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    givenStreakProfile({ numeroCredito: NUMERO, racha: 2 });
    await registerPhysicalPayment(PAY_DEC_14);
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([6, 3]);
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toMatchObject([{ module: 'creditStreak', profiles: 2 }]);
    expect(JSON.stringify(warns)).not.toContain(NUMERO);
  });
});

describe('no se aplica doble', () => {
  it('dos aplicaciones a la vez de la misma cartera → la racha sube una sola vez', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    streakProfileDb.beforeWrite.mockImplementationOnce(() => {
      throw new Error('Mongo caído');
    });
    await registerPhysicalPayment(PAY_DEC_14);
    const payment = storedPayment({ numeroCredito: NUMERO });
    if (!payment) throw new Error('no se guardó la cartera');
    await Promise.all([applyPendingStreakEffects({ payment }), applyPendingStreakEffects({ payment })]);
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([6]);
  });

  it('falla la racha → el pago queda guardado, warn solo con el id de la cartera, pendiente; el reintento la aplica una vez', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    streakProfileDb.beforeWrite.mockImplementationOnce(() => {
      throw new Error('Mongo caído');
    });
    expect((await registerPhysicalPayment(PAY_DEC_14)).kind).toBe('SAVED');
    expect([streaksOf({ numeroCredito: NUMERO }), storedPayment({ numeroCredito: NUMERO })?.history[0]?.streakEffects?.[0]?.appliedAt]).toStrictEqual([[5], null]);
    // El logger enmascara cualquier corrida larga de dígitos; un ObjectId al azar a veces la trae, así que solo se exige que vaya el id.
    expect(loggedLinesAt({ level: 'warn' })).toMatchObject([{ module: 'creditStreak', paymentId: expect.any(String) }]);
    expect(JSON.stringify(loggedLinesAt({ level: 'warn' }))).not.toContain(NUMERO);
    expect(await retryPendingStreakEffects()).toBe(1);
    expect(await retryPendingStreakEffects()).toBe(0);
    expect(streaksOf({ numeroCredito: NUMERO })).toStrictEqual([6]);
  });
});

describe('deshacer un comprobante revierte lo que hizo', () => {
  const PROOF_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60901');
  const PROOF = { _id: PROOF_ID, waId: '525512345678', numeroCredito: NUMERO, createdAt: new Date('2026-12-14T16:00:00.000Z'), status: 'pendiente' };
  const VALIDATE = { proof: PROOF, phoneCreditNumber: null, translations: new Map(), validatedAmount: 750, username: 'ana', now: NOW };
  const REJECT_AFTER = { ...VALIDATE, proof: { ...PROOF, status: 'validado' }, validatedAmount: null };

  it.each([
    { label: 'sumó +1 con racha 5 → regresa a 5', racha: 5, after: [6, 5] },
    { label: 'sumó +1 con racha 0 → 1 y regresa a 0 (nunca baja de 0)', racha: 0, after: [1, 0] }
  ])('$label', async ({ racha, after }) => {
    givenStreakProfile({ numeroCredito: NUMERO, racha });
    await applyProofReviewSafely(VALIDATE);
    const validated = streaksOf({ numeroCredito: NUMERO });
    await applyProofReviewSafely(REJECT_AFTER);
    expect([...validated, ...streaksOf({ numeroCredito: NUMERO })]).toStrictEqual(after);
  });

  it('llegó 2 días hábiles tarde (racha → 1) y se deshace → 0 (WD: "se pasa a 0 si ya iba tarde")', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    vi.setSystemTime(new Date('2026-12-16T18:00:00.000Z'));
    const late = { ...PROOF, createdAt: new Date('2026-12-16T16:00:00.000Z') };
    await applyProofReviewSafely({ ...VALIDATE, proof: late, now: new Date('2026-12-16T18:00:00.000Z') });
    const validated = streaksOf({ numeroCredito: NUMERO });
    await applyProofReviewSafely({ ...REJECT_AFTER, proof: { ...late, status: 'validado' }, now: new Date('2026-12-16T18:00:00.000Z') });
    expect([...validated, ...streaksOf({ numeroCredito: NUMERO })]).toStrictEqual([1, 0]);
  });
});

// "Deshacer un pago viejo" (WD 2026-12-09): si después del pago que se deshace hubo cualquier otro efecto, la racha no
// cambia. Los dos casos del Revisor, de punta a punta con fechas reales (lunes 14, 21 y 28 de diciembre de 2026).
describe('deshacer un pago viejo no mueve la racha', () => {
  const PROOF_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f60902');
  /** Comprobante de la semana 1 (lun 14/12) que llegó el mié 16: 2 días hábiles tarde → la racha queda en 1. */
  const WEEK_1 = { _id: PROOF_ID, waId: '525512345678', numeroCredito: NUMERO, createdAt: new Date('2026-12-16T16:00:00.000Z'), status: 'pendiente' };
  const AT_16 = new Date('2026-12-16T18:00:00.000Z');
  const PHYSICAL = { numeroCredito: NUMERO, amount: 750, username: 'ana' };

  it('RESTART (1) → +1 → +1 (3); deshacer la semana 1 → sigue en 3', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    vi.setSystemTime(AT_16);
    await applyProofReviewSafely({ proof: WEEK_1, phoneCreditNumber: null, translations: new Map(), validatedAmount: 750, username: 'ana', now: AT_16 });
    await registerPhysicalPayment({ ...PHYSICAL, dueDay: '2026-12-21', paidOn: '2026-12-21' });
    await registerPhysicalPayment({ ...PHYSICAL, dueDay: '2026-12-28', paidOn: '2026-12-28' });
    const before = streaksOf({ numeroCredito: NUMERO });
    await applyProofReviewSafely({ proof: { ...WEEK_1, status: 'validado' }, phoneCreditNumber: null, translations: new Map(), validatedAmount: null, username: 'ana', now: AT_16 });
    expect([...before, ...streaksOf({ numeroCredito: NUMERO })]).toStrictEqual([3, 3]);
  });

  it('RESTART → RESET → RESTART → +1 (2); deshacer la semana 1 → sigue en 2', async () => {
    givenStreakProfile({ numeroCredito: NUMERO, racha: 5 });
    vi.setSystemTime(AT_16);
    await applyProofReviewSafely({ proof: WEEK_1, phoneCreditNumber: null, translations: new Map(), validatedAmount: 750, username: 'ana', now: AT_16 });
    // Semana 2 (lun 21) sin cubrir: el jue 24 es el 3.er día hábil → reinicio automático (racha 0).
    vi.setSystemTime(new Date('2026-12-24T18:00:00.000Z'));
    const reset = await mutateCreditPayment({ numeroCredito: NUMERO, mutate: (state) => markAutomaticReset({ state, now: new Date('2026-12-24T18:00:00.000Z') }) });
    expect(reset.kind).toBe('SAVED');
    await registerPhysicalPayment({ ...PHYSICAL, dueDay: '2026-12-21', paidOn: '2026-12-24' });
    await registerPhysicalPayment({ ...PHYSICAL, dueDay: '2026-12-28', paidOn: '2026-12-28' });
    const before = streaksOf({ numeroCredito: NUMERO });
    await applyProofReviewSafely({ proof: { ...WEEK_1, status: 'validado' }, phoneCreditNumber: null, translations: new Map(), validatedAmount: null, username: 'ana', now: AT_16 });
    expect([...before, ...streaksOf({ numeroCredito: NUMERO })]).toStrictEqual([2, 2]);
  });
});

// spec-55 E3b ("Racha tardía del cv" y sus condiciones; H1 de E3b-1, opción (a)): el perfil se encuentra por su crédito
// y, si no, por el NumeroCliente del crédito (un solo perfil). Así un pago del crédito viejo (cv) cubierto DESPUÉS de
// renovar (el perfil ya apunta al cn) sí mueve la racha de la persona. Varios perfiles con ese NumeroCliente → no se
// mueve y queda un warn sin números. Sin NumeroCliente → no se mueve (nunca por un teléfono compartido).
describe('la racha por persona (spec-55 E3b)', () => {
  it('pago del cv a tiempo después de renovar (el perfil ya está en 007777) → la racha de la persona sube a 6', async () => {
    givenStreakCredit({ credit: { numeroCredito: NUMERO, numeroCliente: '0123', waId: '525512345678' } });
    givenStreakProfile({ numeroCredito: '007777', numeroCliente: '0123', racha: 5 });
    await registerPhysicalPayment(PAY_DEC_14);
    expect(streaksOf({ numeroCredito: '007777' })).toStrictEqual([6]);
  });

  it('dos perfiles con ese NumeroCliente → la racha no se mueve; warn sin números', async () => {
    givenStreakCredit({ credit: { numeroCredito: NUMERO, numeroCliente: '0123' } });
    givenStreakProfile({ numeroCredito: '007777', numeroCliente: '0123', racha: 5 });
    givenStreakProfile({ numeroCredito: '008888', numeroCliente: '0123', racha: 2 });
    await registerPhysicalPayment(PAY_DEC_14);
    const warned = loggedLinesAt({ level: 'warn' }).filter((line) => line.message === 'Racha sin mover: varios perfiles con el mismo número de cliente');
    expect([streaksOf({ numeroCredito: '007777' }), streaksOf({ numeroCredito: '008888' }), warned.length]).toStrictEqual([[5], [2], 1]);
    expect(JSON.stringify(warned)).not.toMatch(/000123|007777|008888|0123/);
  });

  it('crédito sin perfil y sin NumeroCliente en un teléfono compartido → no le mueve la racha a la otra persona', async () => {
    givenStreakCredit({ credit: { numeroCredito: NUMERO, waId: '525512345678' } });
    givenStreakProfile({ numeroCredito: '009999', waId: '525512345678', racha: 5 });
    await registerPhysicalPayment(PAY_DEC_14);
    expect(streaksOf({ numeroCredito: '009999' })).toStrictEqual([5]);
  });
});

// spec-55 E3b-2 (H1): la captura deja al crédito viejo y al perfil con el mismo NumeroCliente (el número del viejo, si
// no tenía). Un comprobante del viejo validado DESPUÉS de capturar mueve la racha de la persona (su perfil ya en el cn).
describe('después de capturar la renovación (spec-55 E3b-2)', () => {
  it('comprobante tardío del viejo (validado a tiempo) → la racha del perfil, ya en 7777, sube 5 → 6', async () => {
    givenStreakCredit({ credit: { numeroCredito: NUMERO, numeroCliente: NUMERO, waId: '525512345678' } });
    givenStreakProfile({ numeroCredito: '007777', numeroCliente: NUMERO, racha: 5 });
    const proof = { _id: new Types.ObjectId('64b7f0c2a1b2c3d4e5f60902'), waId: '525512345678', numeroCredito: NUMERO, createdAt: new Date('2026-12-14T16:00:00.000Z'), status: 'pendiente' };
    await applyProofReviewSafely({ proof, phoneCreditNumber: null, translations: new Map(), validatedAmount: 750, username: 'ana', now: NOW });
    expect(streaksOf({ numeroCredito: '007777' })).toStrictEqual([6]);
  });
});
