// Lo que la captura de la renovación (spec-55 E3b-2) le pide a la BD, sobre las mismas colecciones y la misma sesión
// falsa de helpers/creditNumberMigrationStore.ts (proyecto "numeroCliente"): la cita (`findById`, `findOneAndUpdate`
// condicionado a la marca), el perfil activo del teléfono (`findOne`, `exists`, `updateOne` con el pipeline de la
// captura), `create` con índice único de `numeroCredito` (Credit y CreditPayment: un duplicado truena con el 11000 real)
// y si el crédito viejo está liquidado (`findOne().select('settledAt')`). Cada escritura con `{ session }` se deshace si
// la transacción truena. Se importa en setup/creditNumberMigration.setup.ts: agrega estos métodos a los modelos falsos.
import { mongo } from 'mongoose';
import { vi } from 'vitest';
import { collectionOf, fakeClienteCreditoModule, fakeCreditModule, fakeCreditPaymentModule, fakeRenewalAppointmentModule, trackUndo } from './creditNumberMigrationStore.js';
import type {
  DocsOfInput,
  FakeAppointmentCaptureFilter,
  FakeCaptureOptions,
  FakeCopyInput,
  FakeCounterInput,
  FakeNumberedDoc,
  FakeNumberFilter,
  FakeNumberUpdate,
  FakeProfileCaptureUpdate,
  FakeProfileFilter,
  FakeProfileLookupInput
} from './creditNumberMigrationTest.types.js';

/** Copia de un documento, como `.lean()`. */
function copyOf(input: FakeCopyInput): FakeNumberedDoc | null {
  return input.doc ? { ...input.doc } : null;
}

/** El nivel o las renovaciones que calcula Mongo con la expresión del pipeline (+1, o −1 con su piso). */
function evaluateCounter(input: FakeCounterInput): number {
  const { value, expression } = input;
  if ('$add' in expression) return value + expression.$add[1];
  return Math.max(expression.$max[0], value - expression.$max[1].$subtract[1]);
}

/** El perfil activo (o de cualquier estado) de ese teléfono. */
function profileOf(input: FakeProfileLookupInput): FakeNumberedDoc | undefined {
  const { filter } = input;
  return collectionOf({ model: 'ClienteCredito' }).find((doc) => doc.waId === filter.waId && (filter.activo === undefined || doc.activo === filter.activo));
}

/** `Model.create([doc], { session })` con índice único de `numeroCredito`; dentro de la transacción se deshace. */
function createUnique(input: DocsOfInput) {
  return vi.fn((docs: FakeNumberedDoc[], options?: FakeCaptureOptions) => {
    const collection = collectionOf(input);
    for (const doc of docs) {
      if (collection.some((stored) => stored.numeroCredito === doc.numeroCredito)) {
        return Promise.reject(new mongo.MongoServerError({ message: 'E11000 duplicate key error index: numeroCredito_1', code: 11000 }));
      }
      const created = { ...doc };
      collection.push(created);
      trackUndo({ session: options?.session, undo: () => collection.splice(collection.indexOf(created), 1) });
    }
    return Promise.resolve(docs);
  });
}

/** `findOneAndUpdate({ _id, renewalApplied: { $ne: true } }, { $set }, { session }).lean()`: la cita de antes, o null. */
const markAppointment = vi.fn((filter: FakeAppointmentCaptureFilter, update: FakeNumberUpdate, options?: FakeCaptureOptions) => ({
  lean: () => {
    const appointments = collectionOf({ model: 'RenewalAppointment' });
    const index = appointments.findIndex((doc) => doc._id === String(filter._id) && (filter.renewalApplied === undefined || doc.renewalApplied !== true));
    if (index === -1) return Promise.resolve(null);
    const before = appointments[index];
    appointments[index] = { ...before, ...update.$set };
    trackUndo({ session: options?.session, undo: () => (appointments[index] = before) });
    return Promise.resolve(copyOf({ doc: before }));
  }
}));

/**
 * `updateOne(perfil, pipeline, { session })`: la captura (+1/+1, apunta al crédito nuevo y su NumeroCliente) o el
 * cambio de siempre de la cita (+1/+1 al volver a "Renovado", −1/−1 al deshacer).
 */
const moveProfile = vi.fn((filter: FakeProfileFilter, update: FakeProfileCaptureUpdate, options?: FakeCaptureOptions) => {
  const profiles = collectionOf({ model: 'ClienteCredito' });
  const profile = profileOf({ filter });
  if (!profile) return Promise.resolve({ matchedCount: 0, modifiedCount: 0 });
  const [{ $set }] = update;
  const index = profiles.indexOf(profile);
  const numeroCliente = profile.numeroCliente ?? $set.numeroCliente?.$ifNull[1].$literal;
  profiles[index] = {
    ...profile,
    renovaciones: evaluateCounter({ value: profile.renovaciones ?? 0, expression: $set.renovaciones }),
    nivel: evaluateCounter({ value: profile.nivel ?? 1, expression: $set.nivel }),
    ...($set.numeroCredito && { numeroCredito: $set.numeroCredito.$literal }),
    ...(numeroCliente !== undefined && { numeroCliente })
  };
  trackUndo({ session: options?.session, undo: () => (profiles[index] = profile) });
  return Promise.resolve({ matchedCount: 1, modifiedCount: 1 });
});

Object.assign(fakeRenewalAppointmentModule.RenewalAppointment, {
  findById: vi.fn((id: unknown) => ({ lean: () => Promise.resolve(copyOf({ doc: collectionOf({ model: 'RenewalAppointment' }).find((doc) => doc._id === String(id)) })) })),
  findOneAndUpdate: markAppointment
});
Object.assign(fakeClienteCreditoModule.ClienteCredito, {
  findOne: vi.fn((filter: FakeProfileFilter) => ({ lean: () => Promise.resolve(copyOf({ doc: profileOf({ filter }) })) })),
  exists: vi.fn((filter: FakeProfileFilter) => Promise.resolve(profileOf({ filter }) ? { _id: 'perfil' } : null)),
  updateOne: moveProfile
});
Object.assign(fakeCreditModule.Credit, { create: createUnique({ model: 'Credit' }) });
Object.assign(fakeCreditPaymentModule.CreditPayment, {
  create: createUnique({ model: 'CreditPayment' }),
  findOne: vi.fn((filter: FakeNumberFilter) => ({
    select: (_fields: string) => ({
      lean: () => Promise.resolve(copyOf({ doc: collectionOf({ model: 'CreditPayment' }).find((doc) => doc.numeroCredito === filter.numeroCredito) }))
    })
  }))
});
