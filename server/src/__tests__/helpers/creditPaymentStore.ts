// BD falsa de `CreditPayment` (spec-18 B1) con la semántica de Mongo que usa el service: leer por número, crear con
// `numeroCredito` único (11000 si ya existe) y escribir solo si `_id` y `revision` coinciden (devuelve el documento
// nuevo o `null`). Cada test la carga con `vi.hoisted` y la usa en su `vi.mock`. Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  CreditPaymentCreateFixture,
  CreditPaymentDocFixture,
  CreditPaymentFilterFixture,
  CreditPaymentUpdateFixture,
  GivenCreditPaymentInput,
  HoldsProofInput,
  StoredPaymentInput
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
  docs.set(input.numeroCredito, { ...input.state, numeroCredito: input.numeroCredito, _id: new Types.ObjectId(), revision: 0, updatedAt: new Date() });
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
