// Cambiar el estado de una cita de renovación (spec-55 E3a, services/renewalAppointmentStatus.service.ts) sobre BD
// falsas en este archivo: las citas (findById, findOneAndUpdate que devuelve la cita de ANTES, updateOne con filtro),
// el perfil del piloto (exists y updateOne con pipeline: se fija la expresión literal y si encontró el perfil), la
// Cartera (si el crédito está liquidado) y Créditos (el nombre). Esperados literales del spec ("Bordes de E3a",
// "Respuestas de WD para E3a" y "Compensación de E3a"):
// - de cualquier estado a cualquiera; solo "Renovado" tiene efecto: al entrar +1 renovación y +1 nivel, al salir −1 y
//   −1 sobre el valor actual (nivel ≥ 1, renovaciones ≥ 0); una vez por cita (doble clic suma una vez); dos citas → +2;
// - entrar a "Renovado" sin crédito liquidado o sin cartera → 409 CREDITO_SIN_LIQUIDAR; sin perfil → 409; nada cambia;
//   salir nunca se bloquea;
// - si el perfil no aparece al escribir (matchedCount 0) al entrar → la cita regresa a su estado y marca, 409; si la
//   escritura truena → regresa y sube el error; al salir sin perfil → queda el estado nuevo sin marca y un log sin PII.
// spec-55 E3b-2 (cambio de preparación declarado, Arquitecto): la PRIMERA entrada a "Renovado" ahora es la captura del
// crédito nuevo (su archivo: renewalCapture.service.test.ts); sin captura → 400 DATOS_INVALIDOS. El camino +1/−1 de
// arriba es el de "volver a Renovado" ("Bordes de E3b" 3): las citas se siembran como las deja la app después de
// capturar y deshacer (con `capturedCreditNumber`), y sus esperados no cambian.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChangeToInput,
  FakeAppointmentFilter,
  FakeAppointmentRow,
  FakeAppointmentUpdate,
  FakePilotoProfile,
  FakePilotoProfileFilter,
  FakeSettledPayment,
  GivenAppointmentInput
} from './helpers/renewalAppointmentTest.types.js';

const db = vi.hoisted(() => {
  const appointments: FakeAppointmentRow[] = [];
  const settledAt: FakeSettledPayment = { value: new Date('2026-12-10T18:00:00.000Z'), hasPayment: true };
  const profiles: FakePilotoProfile[] = [];
  /** ¿Algún perfil cumple el filtro? Igualdad de cada campo del filtro, como Mongo (sin normalizar aquí). */
  const matches = (filter: FakePilotoProfileFilter) =>
    profiles.some((profile) => (filter.waId === undefined || profile.waId === filter.waId) && (filter.activo === undefined || profile.activo === filter.activo));
  return {
    appointments,
    settledAt,
    profiles,
    matches,
    profileUpdate: vi.fn((filter: FakePilotoProfileFilter, _update: object[], _options: object): Promise<{ matchedCount: number; modifiedCount: number }> =>
      Promise.resolve(matches(filter) ? { matchedCount: 1, modifiedCount: 1 } : { matchedCount: 0, modifiedCount: 0 }))
  };
});

/** La cita con ese id (la de la BD falsa, no una copia). */
function stored(id: unknown): FakeAppointmentRow | undefined {
  return db.appointments.find((row) => row._id.toString() === String(id));
}

vi.mock('../models/RenovacionCita.js', () => ({
  RenewalAppointment: {
    findById: (id: string) => ({ lean: () => Promise.resolve(stored(id) ? { ...stored(id) } : null) }),
    findOneAndUpdate: (filter: FakeAppointmentFilter, update: FakeAppointmentUpdate, _options: object) => ({
      lean: () => {
        const row = stored(filter._id);
        if (!row) return Promise.resolve(null);
        const before = { ...row };
        Object.assign(row, update.$set);
        return Promise.resolve(before);
      }
    }),
    updateOne: (filter: FakeAppointmentFilter, update: FakeAppointmentUpdate) => {
      const row = stored(filter._id);
      if (row && row.status === filter.status && row.renewalApplied === filter.renewalApplied) Object.assign(row, update.$set);
      return Promise.resolve({ matchedCount: row ? 1 : 0 });
    }
  }
}));
vi.mock('../models/ClienteCredito.js', () => ({
  ClienteCredito: {
    exists: (filter: FakePilotoProfileFilter) => Promise.resolve(db.matches(filter) ? { _id: 'perfil-1' } : null),
    updateOne: db.profileUpdate
  }
}));
vi.mock('../models/CreditPayment.js', () => ({
  CreditPayment: {
    findOne: (_filter: object) => ({ select: () => ({ lean: () => Promise.resolve(db.settledAt.hasPayment ? { settledAt: db.settledAt.value } : null) }) })
  }
}));
vi.mock('../models/Credit.js', () => ({
  Credit: { find: (_filter: object) => ({ select: () => ({ lean: () => Promise.resolve([{ numeroCredito: '10483', nombre: 'RUIZ LOPEZ ANA MARIA' }]) }) }) }
}));

import { changeAppointmentStatus } from '../services/renewalAppointmentStatus.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const ID = '6720f0a1b2c3d4e5f6a7b8c9';
const OTHER_ID = '6720f0a1b2c3d4e5f6a7b8ca';
const WAID = '525512345678';
const APPLY = [{ $set: { renovaciones: { $add: ['$renovaciones', 1] }, nivel: { $add: ['$nivel', 1] } } }];
const UNDO = [{ $set: { renovaciones: { $max: [0, { $subtract: ['$renovaciones', 1] }] }, nivel: { $max: [1, { $subtract: ['$nivel', 1] }] } } }];
/** Filtro del perfil (spec-55 E3a R1, `clienteWaIdFilter`): al entrar, solo el activo; al salir, el de ese teléfono. */
const ACTIVE = { waId: WAID, activo: true };
const ANY_STATE = { waId: WAID };
const NOT_SETTLED = { status: 409, code: 'CREDITO_SIN_LIQUIDAR', message: 'Este cliente todavía no termina de pagar su crédito actual; márcalo como Renovado cuando quede liquidado.' };
const NO_PROFILE = { status: 409, code: 'SIN_PERFIL_PILOTO', message: 'Este cliente no tiene perfil del piloto; súbelo en el CSV antes de marcarlo como Renovado.' };

/**
 * Deja una cita guardada: por defecto, una que ya capturó su crédito nuevo (007777) y luego se deshizo (sin la marca,
 * fuera de "Renovado"), así entrar a "Renovado" es "volver" (+1/+1 sin formulario).
 */
function givenAppointment(input: GivenAppointmentInput): void {
  db.appointments.push({
    _id: new Types.ObjectId(ID), waId: WAID, numeroCredito: '10483', monto: 8000, plazoSemanas: 8, tasaSemanal: 0.025, cuotaSemanal: 1200,
    fechaCita: '2026-12-18', status: 'pendiente_confirmacion', renewalApplied: false, capturedCreditNumber: '007777', createdAt: new Date('2026-12-14T18:00:00.000Z'),
    updatedAt: new Date('2026-12-14T18:00:00.000Z'), ...input.appointment
  });
}

/** El panel mueve la cita a ese estado. */
function changeTo(input: ChangeToInput) {
  return changeAppointmentStatus({ id: input.id, status: input.status });
}

/** Las citas como [estado, marca]. */
function appointments() {
  return db.appointments.map((row) => [row.status, row.renewalApplied]);
}

/** Qué se le escribió al perfil, en orden: [efecto, filtro]. */
function profileEffects() {
  return db.profileUpdate.mock.calls.map(([filter, update]) => {
    if (JSON.stringify(update) === JSON.stringify(APPLY)) return ['APPLY', filter];
    return [JSON.stringify(update) === JSON.stringify(UNDO) ? 'UNDO' : 'OTRO', filter];
  });
}

beforeEach(() => {
  db.appointments.length = 0;
  db.settledAt.value = new Date('2026-12-10T18:00:00.000Z');
  db.settledAt.hasPayment = true;
  db.profiles.length = 0;
  db.profiles.push({ waId: WAID, activo: true });
  db.profileUpdate.mockClear();
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('entrar a "Renovado"', () => {
  it('primera vez (sin crédito capturado) y sin captura → 400 DATOS_INVALIDOS; nada cambia', async () => {
    givenAppointment({ appointment: { capturedCreditNumber: null } });
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toMatchObject({ status: 400, code: 'DATOS_INVALIDOS', message: 'Revisa los datos e intenta de nuevo.' });
    expect([appointments(), profileEffects()]).toStrictEqual([[['pendiente_confirmacion', false]], []]);
  });

  it('crédito liquidado y con perfil → +1 renovación y +1 nivel; la cita queda renovado con la marca; responde la cita del panel', async () => {
    givenAppointment({ appointment: {} });
    expect(await changeTo({ id: ID, status: 'renovado' })).toStrictEqual({
      id: ID, waId: WAID, numeroCredito: '10483', nombre: 'RUIZ LOPEZ ANA MARIA', monto: 8000, plazoSemanas: 8, cuotaSemanal: 1200,
      fechaCita: '2026-12-18', status: 'renovado', createdAt: '2026-12-14T18:00:00.000Z',
      // spec-55 E3b-3 (cambio declarado): la cita ya capturó su crédito nuevo (volver a "Renovado"): sale su número.
      capturedCreditNumber: '007777'
    });
    expect([appointments(), profileEffects()]).toStrictEqual([[['renovado', true]], [['APPLY', ACTIVE]]]);
    expect(db.profileUpdate.mock.calls[0]?.[2]).toStrictEqual({ updatePipeline: true });
  });

  it.each([
    ['el crédito no está liquidado', () => { db.settledAt.value = null; }, NOT_SETTLED],
    ['el crédito no aparece en la Cartera', () => { db.settledAt.hasPayment = false; }, NOT_SETTLED],
    ['el teléfono no tiene perfil del piloto', () => { db.profiles.length = 0; }, NO_PROFILE]
  ])('%s → 409 y nada cambia', async (_label, given, error) => {
    givenAppointment({ appointment: {} });
    given();
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toMatchObject(error);
    expect([appointments(), profileEffects()]).toStrictEqual([[['pendiente_confirmacion', false]], []]);
  });

  it('el perfil desaparece entre la revisión y la escritura (matchedCount 0) → la cita regresa a su estado y marca, 409', async () => {
    givenAppointment({ appointment: { status: 'por_confirmar_renovacion' } });
    db.profileUpdate.mockResolvedValueOnce({ matchedCount: 0, modifiedCount: 0 });
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toMatchObject(NO_PROFILE);
    expect(appointments()).toStrictEqual([['por_confirmar_renovacion', false]]);
  });

  it('la escritura del perfil truena → la cita regresa y sube el mismo error', async () => {
    givenAppointment({ appointment: {} });
    const failure = new Error('Mongo caído');
    db.profileUpdate.mockRejectedValueOnce(failure);
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toBe(failure);
    expect(appointments()).toStrictEqual([['pendiente_confirmacion', false]]);
  });

  it('doble clic: dos veces "renovado" a la misma cita → +1 una sola vez (la segunda no revisa ni suma)', async () => {
    givenAppointment({ appointment: {} });
    await changeTo({ id: ID, status: 'renovado' });
    db.settledAt.value = null;
    await changeTo({ id: ID, status: 'renovado' });
    expect([appointments(), profileEffects()]).toStrictEqual([[['renovado', true]], [['APPLY', ACTIVE]]]);
  });

  it('dos citas distintas del mismo teléfono, ambas "renovado" → +2', async () => {
    givenAppointment({ appointment: {} });
    givenAppointment({ appointment: { _id: new Types.ObjectId(OTHER_ID), capturedCreditNumber: '008888' } });
    await changeTo({ id: ID, status: 'renovado' });
    await changeTo({ id: OTHER_ID, status: 'renovado' });
    expect(profileEffects()).toStrictEqual([['APPLY', ACTIVE], ['APPLY', ACTIVE]]);
  });
});

describe('salir de "Renovado"', () => {
  it('a "no_renovo" → −1 y −1 con piso (nivel ≥ 1, renovaciones ≥ 0) y se quita la marca; nunca se bloquea', async () => {
    givenAppointment({ appointment: { status: 'renovado', renewalApplied: true } });
    db.settledAt.hasPayment = false;
    await changeTo({ id: ID, status: 'no_renovo' });
    expect([appointments(), profileEffects()]).toStrictEqual([[['no_renovo', false]], [['UNDO', ANY_STATE]]]);
  });

  it('el teléfono ya no tiene perfil (matchedCount 0) → queda el estado nuevo sin la marca, sin −1, y un warn solo con el id de la cita', async () => {
    givenAppointment({ appointment: { status: 'renovado', renewalApplied: true } });
    db.profiles.length = 0;
    await changeTo({ id: ID, status: 'por_confirmar_renovacion' });
    expect(appointments()).toStrictEqual([['por_confirmar_renovacion', false]]);
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toStrictEqual([expect.objectContaining({ appointmentId: ID })]);
    expect(JSON.stringify(warns)).not.toContain(WAID);
  });

  it('el perfil ya está en el piso (lo encuentra, no lo cambia) → sin warn ni error', async () => {
    givenAppointment({ appointment: { status: 'renovado', renewalApplied: true } });
    db.profileUpdate.mockResolvedValueOnce({ matchedCount: 1, modifiedCount: 0 });
    await changeTo({ id: ID, status: 'no_renovo' });
    expect([appointments(), loggedLinesAt({ level: 'warn' }), loggedLinesAt({ level: 'error' })]).toStrictEqual([[['no_renovo', false]], [], []]);
  });

  it('volver a entrar después de salir suma de nuevo una vez: APPLY, UNDO, APPLY', async () => {
    givenAppointment({ appointment: {} });
    await changeTo({ id: ID, status: 'renovado' });
    await changeTo({ id: ID, status: 'no_renovo' });
    await changeTo({ id: ID, status: 'renovado' });
    expect(profileEffects()).toStrictEqual([['APPLY', ACTIVE], ['UNDO', ANY_STATE], ['APPLY', ACTIVE]]);
  });
});

// spec-55 E3a R1 ("Revisión 1" y su "Ajuste"): el perfil se busca con el filtro del piloto (521… → 52…); al entrar solo
// cuenta el activo; al salir se resta aunque esté inactivo (que no quede un +1 pegado).
describe('el perfil del teléfono (R1)', () => {
  it('cita con el teléfono 521… y perfil guardado 52… → +1 sobre ese perfil', async () => {
    givenAppointment({ appointment: { waId: '5215512345678' } });
    await changeTo({ id: ID, status: 'renovado' });
    expect([appointments(), profileEffects()]).toStrictEqual([[['renovado', true]], [['APPLY', ACTIVE]]]);
  });

  it('entrar con el perfil inactivo → 409 SIN_PERFIL_PILOTO, sin tocar la cita ni el perfil', async () => {
    givenAppointment({ appointment: {} });
    db.profiles[0] = { waId: WAID, activo: false };
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toMatchObject(NO_PROFILE);
    expect([appointments(), profileEffects()]).toStrictEqual([[['pendiente_confirmacion', false]], []]);
  });

  it('salir con el perfil inactivo → sí resta (con su piso), sin warn de "sin perfil"', async () => {
    givenAppointment({ appointment: { waId: '5215512345678', status: 'renovado', renewalApplied: true } });
    db.profiles[0] = { waId: WAID, activo: false };
    await changeTo({ id: ID, status: 'no_renovo' });
    expect([appointments(), profileEffects(), loggedLinesAt({ level: 'warn' })]).toStrictEqual([[['no_renovo', false]], [['UNDO', ANY_STATE]], []]);
  });
});

describe('otros cambios', () => {
  it('entre estados que no son "Renovado" → solo cambia el estado, sin revisar el crédito ni tocar el perfil', async () => {
    givenAppointment({ appointment: {} });
    db.settledAt.hasPayment = false;
    db.profiles.length = 0;
    await changeTo({ id: ID, status: 'por_confirmar_renovacion' });
    await changeTo({ id: ID, status: 'pendiente_fecha' });
    expect([appointments(), profileEffects()]).toStrictEqual([[['pendiente_fecha', false]], []]);
  });

  it('la cita no existe → 404 "La cita ya no existe."', async () => {
    await expect(changeTo({ id: ID, status: 'renovado' })).rejects.toMatchObject({ status: 404, code: 'CITA_NO_ENCONTRADA', message: 'La cita ya no existe.' });
  });
});
