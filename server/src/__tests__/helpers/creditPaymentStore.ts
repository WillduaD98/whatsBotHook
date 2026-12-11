// BD falsa de `CreditPayment` (spec-18 B1) con la semántica de Mongo que usa el service: leer por número, crear con
// `numeroCredito` único (11000 si ya existe) y escribir solo si `_id` y `revision` coinciden (devuelve el documento
// nuevo o `null`). spec-33 suma: marcar un efecto de la racha como aplicado (`updateOne` con `arrayFilters`, sin tocar
// `revision`) y las dos búsquedas de la racha (efectos pendientes; pagos sin cubrir para el reinicio automático). Los
// `vi.mock` están en setup/cartera.setup.ts. Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  CreditPaymentCreateFixture,
  CreditPaymentDocFixture,
  CreditPaymentFilterFixture,
  CreditPaymentUpdateFixture,
  GivenCreditPaymentInput,
  HoldsProofInput,
  MarkAppliedInput,
  StoredPaymentInput,
  StreakMarkFilterFixture,
  StreakMarkOptionsFixture,
  StreakMarkUpdateFixture,
  StreakPaymentQueryFixture
} from './creditPaymentTest.types.js';

const docs = new Map<string, CreditPaymentDocFixture>();

/** El documento tiene aplicado ese comprobante, en el pago que toca o en uno cerrado (como el `$or` de Mongo). */
function holdsProof(input: HoldsProofInput): boolean {
  const { doc, proofId } = input;
  const inCycle = doc.applications.some((application) => application.proofId === proofId);
  return inCycle || doc.history.some((closed) => closed.applications.some((application) => application.proofId === proofId));
}

/** El documento que cumple el filtro (por número, por `_id` y `revision`, o por el comprobante que tiene aplicado). */
function matching(filter: CreditPaymentFilterFixture): CreditPaymentDocFixture | undefined {
  const proofId = filter.$or?.[0]?.['applications.proofId'];
  return [...docs.values()].find((doc) => {
    if (proofId !== undefined) return holdsProof({ doc, proofId });
    return filter.numeroCredito !== undefined
      ? doc.numeroCredito === filter.numeroCredito
      : doc._id.equals(filter._id ?? new Types.ObjectId()) && doc.revision === filter.revision;
  });
}

/** Copia de lo guardado, como la devuelve `.lean()` (el `_id` sigue siendo ObjectId); `null` si no hay. */
function copyOf(doc: CreditPaymentDocFixture | undefined): CreditPaymentDocFixture | null {
  return doc ? { ...doc } : null;
}

/** El documento con ese efecto marcado aplicado (en el pago que toca, o en el cerrado que tiene esa clave). */
function markApplied(input: MarkAppliedInput): CreditPaymentDocFixture {
  const { doc, inHistory, key, at } = input;
  const mark = <TCycle extends { streakEffects?: CreditPaymentDocFixture['streakEffects'] }>(cycle: TCycle): TCycle => ({
    ...cycle,
    streakEffects: cycle.streakEffects?.map((effect) => (effect.key === key ? { ...effect, appliedAt: at } : effect))
  });
  if (!inHistory) return mark(doc);
  return { ...doc, history: doc.history.map((cycle) => (cycle.streakEffects?.some((effect) => effect.key === key) ? mark(cycle) : cycle)) };
}

/** Los documentos que cumplen una búsqueda de la racha: con efectos pendientes, o sin cubrir en el rango y sin reinicio. */
function matchingStreakQuery(filter: StreakPaymentQueryFixture): CreditPaymentDocFixture[] {
  const all = [...docs.values()].sort((a, b) => a.dueDay.localeCompare(b.dueDay));
  if (filter.$or) {
    const pending = (effects: CreditPaymentDocFixture['streakEffects']) => (effects ?? []).some((effect) => effect.appliedAt === null);
    return all.filter((doc) => pending(doc.streakEffects) || doc.history.some((cycle) => pending(cycle.streakEffects)));
  }
  const range = filter.dueDay;
  return all.filter((doc) => range && doc.dueDay >= range.$gte && doc.dueDay < range.$lt && !(doc.streakEffects ?? []).some((effect) => effect.change === 'RESET'));
}

/** Los `vi.fn` del modelo; `beforeWrite` deja simular que alguien escribió entre la lectura y la escritura. */
export const creditPaymentDb = {
  beforeWrite: vi.fn((): void => undefined),
  findOne: vi.fn((filter: CreditPaymentFilterFixture) => ({ lean: () => Promise.resolve(copyOf(matching(filter))) })),
  findOneAndUpdate: vi.fn((filter: CreditPaymentFilterFixture, update: CreditPaymentUpdateFixture, _options: object) => ({
    lean: () => {
      creditPaymentDb.beforeWrite();
      const doc = matching(filter);
      if (!doc) return Promise.resolve(null);
      const saved = { ...doc, ...update.$set, revision: doc.revision + update.$inc.revision };
      docs.set(doc.numeroCredito, saved);
      return Promise.resolve(copyOf(saved));
    }
  })),
  // spec-33: marca un efecto de la racha como aplicado, sin subir `revision`.
  updateOne: vi.fn((filter: StreakMarkFilterFixture, update: StreakMarkUpdateFixture, options: StreakMarkOptionsFixture) => {
    const doc = [...docs.values()].find((stored) => stored._id.equals(filter._id));
    const [[path, at] = ['', new Date()]] = Object.entries(update.$set);
    const key = options.arrayFilters.at(-1)?.['effect.key'] ?? '';
    if (doc) docs.set(doc.numeroCredito, markApplied({ doc, inHistory: path.startsWith('history'), key, at }));
    return Promise.resolve({ acknowledged: true, matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 });
  }),
  // spec-33: el reintento (`find().limit().lean()`) y el barrido (`find(filtro, proyección).sort().limit().lean()`).
  find: vi.fn((filter: StreakPaymentQueryFixture, _projection?: object) => {
    const chain = {
      sort: (_order: object) => chain,
      limit: (max: number) => ({ lean: () => Promise.resolve(matchingStreakQuery(filter).slice(0, max).map((doc) => ({ ...doc }))) })
    };
    return chain;
  }),
  create: vi.fn((doc: CreditPaymentCreateFixture) => {
    if (docs.has(doc.numeroCredito)) return Promise.reject(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    docs.set(doc.numeroCredito, { ...doc, _id: new Types.ObjectId(), revision: 0, updatedAt: new Date() });
    return Promise.resolve({});
  })
};

/** Módulo falso de models/CreditPayment.ts. */
export const fakeCreditPaymentModule = { CreditPayment: creditPaymentDb };

/** Cada caso arranca con la BD vacía. */
export function resetCreditPaymentDb(): void {
  docs.clear();
  for (const fake of Object.values(creditPaymentDb)) fake.mockClear();
  creditPaymentDb.beforeWrite.mockImplementation(() => undefined);
}

/** Guarda un crédito con su cartera (revision 0). */
export function givenCreditPayment(input: GivenCreditPaymentInput): void {
  const prefs = input.reminderPrefs ? { reminderPrefs: input.reminderPrefs } : {};
  docs.set(input.numeroCredito, { ...input.state, ...prefs, numeroCredito: input.numeroCredito, _id: new Types.ObjectId(), revision: 0, updatedAt: new Date() });
}

/** El documento guardado de ese crédito (o `undefined`). */
export function storedPayment(input: StoredPaymentInput): CreditPaymentDocFixture | undefined {
  return docs.get(input.numeroCredito);
}

/** Simula que otro proceso cambió el crédito: sube su `revision` sin tocar el estado. */
export function bumpRevision(input: StoredPaymentInput): void {
  const doc = docs.get(input.numeroCredito);
  if (doc) docs.set(input.numeroCredito, { ...doc, revision: doc.revision + 1 });
}
