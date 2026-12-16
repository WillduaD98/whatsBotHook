// BD falsa del cambio de número, de la carga con el formato nuevo y de la traducción del número de cliente (spec-56
// E1b-2 y E1c, opción A del Arquitecto): una colección por modelo (Credit, CreditPayment, PaymentReminderLog, Message,
// RenewalAppointment, ClienteCredito) que interpreta solo los filtros de `migrateCreditNumber`, `readExistingNumbers`,
// `readEditedPhones`, `Credit.exists`, la traducción (créditos activos por teléfono y carteras liquidadas), la lectura
// de todos los créditos de un WhatsApp (E2),
// `findCreditForPhone` y los `bulkWrite` de la carga de siempre, con la semántica de Mongo que usan (igualdad;
// `numeroCliente: null` = sin él). La sesión falsa (`startSession`) da commit y abort: cada escritura con `{ session }`
// guarda cómo deshacerse y, si la transacción lanza, se deshace todo. `failOn` hace tronar la escritura N de un modelo.
// Los stores de otros flujos no se tocan (sus filtros son otros).
import { vi } from 'vitest';
import type {
  DocsOfInput,
  FailOnInput,
  FakeBulkUpsertInput,
  FakeLeanInput,
  FakeMatchInput,
  FakeClientNumberExistsFilter,
  FakeExistingCreditsFilter,
  FakeModelName,
  FakeNumberedDoc,
  FakeNumberFilter,
  FakeNumbersInFilter,
  FakePhoneCreditMatchInput,
  FakePhoneOnlyFilter,
  FakePhoneCreditsFilter,
  FakeNumberUpdate,
  FakeSession,
  FakeTransactionWork,
  FakeUpsertOperation,
  FakeWriteInput,
  FakeWriteOptions,
  FakeWriteRecord,
  GivenDocsInput,
  TrackUndoInput
} from './creditNumberMigrationTest.types.js';

const collections: Record<FakeModelName, FakeNumberedDoc[]> = {
  Credit: [],
  CreditPayment: [],
  PaymentReminderLog: [],
  Message: [],
  RenewalAppointment: [],
  ClienteCredito: []
};

/** Cada escritura de la migración, en orden, con su sesión. */
export const migrationWrites: FakeWriteRecord[] = [];
/** Las sesiones que se abrieron, en orden. */
export const sessions: FakeSession[] = [];
const writeCounts = new Map<FakeModelName, number>();
let failure: FailOnInput | null = null;

/** ¿El documento cumple el filtro (igualdad; `null` = el campo falta o es null)? */
function matches(input: FakeMatchInput): boolean {
  return Object.entries(input.filter).every(([field, value]) => {
    const held: unknown = Reflect.get(input.doc, field);
    if (value === null) return held === undefined || held === null;
    // `$in` de Mongo: un null de la lista también cumple con el campo ausente (spec-60: el filtro sin NumeroCliente de clientNumberMigration.service).
    if (typeof value === 'object') return value.$in.some((option) => (option === null ? held === undefined || held === null : held === option));
    return held === value;
  });
}

/** Si esta escritura es la que `failOn` pidió hacer tronar, truena (como un error de red de Mongo). */
function countWrite(input: DocsOfInput): void {
  const { model } = input;
  const count = (writeCounts.get(model) ?? 0) + 1;
  writeCounts.set(model, count);
  if (failure?.model === model && failure.call === count) throw new Error('fallo inyectado en la BD falsa');
}

/** Escribe `$set` en los documentos que cumplen (uno o todos); dentro de una sesión, guarda cómo deshacerlo. */
function write(input: FakeWriteInput) {
  const { model, many, filter, update, options } = input;
  migrationWrites.push({ model, filter, session: options?.session?.id ?? null });
  countWrite({ model });
  const docs = collections[model];
  const indexes = docs.flatMap((doc, index) => (matches({ doc, filter }) ? [index] : [])).slice(0, many ? undefined : 1);
  for (const index of indexes) {
    const before = docs[index];
    docs[index] = { ...before, ...update.$set };
    options?.session?.undo.push(() => {
      docs[index] = before;
    });
  }
  return Promise.resolve({ matchedCount: indexes.length, modifiedCount: indexes.length });
}

/** `bulkWrite` de la carga de siempre (sin sesión): cada upsert actualiza el que cumple o crea uno nuevo. */
function bulkUpsert(input: FakeBulkUpsertInput) {
  const docs = collections[input.model];
  let upsertedCount = 0;
  let modifiedCount = 0;
  for (const { updateOne } of input.operations) {
    const index = docs.findIndex((doc) => matches({ doc, filter: updateOne.filter }));
    if (index === -1) {
      docs.push({ tag: 'csv', ...updateOne.filter, ...updateOne.update.$set });
      upsertedCount += 1;
    } else {
      docs[index] = { ...docs[index], ...updateOne.update.$set };
      modifiedCount += 1;
    }
  }
  return Promise.resolve({ upsertedCount, modifiedCount });
}

/** Lectura `.lean()` (o `.select().lean()`) de copias. */
function leanOf(input: FakeLeanInput) {
  const lean = () => Promise.resolve(input.docs.map((doc) => ({ ...doc })));
  return { lean, select: (_fields: string) => ({ lean }) };
}

/** ¿El crédito cumple el filtro de la traducción o de `findCreditForPhone` (activo, teléfono y número)? */
function matchesPhoneCredit(input: FakePhoneCreditMatchInput): boolean {
  const { doc, filter } = input;
  const byClient = filter.numeroCliente === undefined || filter.numeroCliente.$in.includes(doc.numeroCliente ?? '');
  return matchesCreditNumber(input) && byClient && (doc.activo ?? true) === filter.activo && filter.waId.$in.includes(doc.waId ?? '');
}

/** ¿El número de crédito cumple el filtro (exacto, `$in` o sin filtro)? */
function matchesCreditNumber(input: FakePhoneCreditMatchInput): boolean {
  const { numeroCredito } = input.filter;
  if (numeroCredito === undefined) return true;
  return typeof numeroCredito === 'string' ? input.doc.numeroCredito === numeroCredito : numeroCredito.$in.includes(input.doc.numeroCredito ?? '');
}

/**
 * `Credit.find`: la lectura de `readExistingNumbers` (`$or`), la de `readEditedPhones` (teléfonos corregidos) o las de
 * la traducción del número de cliente (por teléfono, activos).
 */
function findCredits(filter: FakeExistingCreditsFilter | FakeNumbersInFilter | FakePhoneCreditsFilter | FakePhoneOnlyFilter) {
  if ('activo' in filter) return leanOf({ docs: collections.Credit.filter((doc) => matchesPhoneCredit({ doc, filter })) });
  if (!('numeroCredito' in filter) && !('$or' in filter)) return leanOf({ docs: collections.Credit.filter((doc) => filter.waId.$in.includes(doc.waId ?? '')) });
  if ('$or' in filter) {
    const [{ numeroCredito: byCredit }, { numeroCliente: byClient }] = filter.$or;
    return leanOf({ docs: collections.Credit.filter((doc) => byCredit.$in.includes(doc.numeroCredito ?? '') || byClient.$in.includes(doc.numeroCliente ?? '')) });
  }
  const editedOnly = filter.phoneEditedAt !== undefined;
  return leanOf({ docs: collections.Credit.filter((doc) => filter.numeroCredito.$in.includes(doc.numeroCredito ?? '') && (!editedOnly || doc.phoneEditedAt != null)) });
}

/** Escrituras por modelo (lo que usa la migración), con el modelo atado. */
function writersOf(input: DocsOfInput) {
  const { model } = input;
  return {
    updateOne: vi.fn((filter: FakeNumberFilter, update: FakeNumberUpdate, options?: FakeWriteOptions) => write({ model, many: false, filter, update, options })),
    updateMany: vi.fn((filter: FakeNumberFilter, update: FakeNumberUpdate, options?: FakeWriteOptions) => write({ model, many: true, filter, update, options }))
  };
}

/** Los módulos de modelo falsos, para `vi.mock` (setup/creditNumberMigration.setup.ts). */
export const fakeCreditModule = {
  Credit: {
    ...writersOf({ model: 'Credit' }),
    find: vi.fn(findCredits),
    findOne: vi.fn((filter: FakePhoneCreditsFilter | FakeNumberFilter, _projection?: object) => ({
      lean: () => {
        const found = 'activo' in filter ? collections.Credit.find((doc) => matchesPhoneCredit({ doc, filter })) : collections.Credit.find((doc) => matches({ doc, filter }));
        return Promise.resolve(found ? { ...found } : null);
      }
    })),
    exists: vi.fn((_filter: FakeClientNumberExistsFilter) => Promise.resolve(collections.Credit.some((doc) => typeof doc.numeroCliente === 'string') ? { _id: 'x' } : null)),
    bulkWrite: vi.fn((operations: FakeUpsertOperation[]) => bulkUpsert({ model: 'Credit', operations }))
  }
};
export const fakeCreditPaymentModule = {
  CreditPayment: {
    ...writersOf({ model: 'CreditPayment' }),
    find: vi.fn((filter: FakeNumbersInFilter) =>
      leanOf({ docs: collections.CreditPayment.filter((doc) => filter.numeroCredito.$in.includes(doc.numeroCredito ?? '') && (filter.settledAt === undefined || doc.settledAt != null)) })
    )
  }
};
export const fakePaymentReminderLogModule = { PaymentReminderLog: writersOf({ model: 'PaymentReminderLog' }) };
export const fakeMessageModule = { Message: writersOf({ model: 'Message' }) };
export const fakeRenewalAppointmentModule = { RenewalAppointment: writersOf({ model: 'RenewalAppointment' }) };
export const fakeClienteCreditoModule = {
  ClienteCredito: { ...writersOf({ model: 'ClienteCredito' }), bulkWrite: vi.fn((operations: FakeUpsertOperation[]) => bulkUpsert({ model: 'ClienteCredito', operations })) }
};

/** `mongoose.startSession()`: una sesión nueva con commit y abort. */
export function startSession(): Promise<FakeSession> {
  const session: FakeSession = {
    id: sessions.length + 1,
    undo: [],
    ended: false,
    withTransaction: async (work: FakeTransactionWork) => {
      try {
        await work();
        session.undo.length = 0;
      } catch (error) {
        for (const undo of session.undo.reverse()) undo();
        session.undo.length = 0;
        throw error;
      }
    },
    endSession: () => {
      session.ended = true;
      return Promise.resolve();
    }
  };
  sessions.push(session);
  return Promise.resolve(session);
}

/** Siembra documentos como los deja la app. */
export function givenDocs(input: GivenDocsInput): void {
  collections[input.model].push(...input.docs.map((doc) => ({ ...doc })));
}

/** Copia de lo guardado en ese modelo. */
export function docsOf(input: DocsOfInput): FakeNumberedDoc[] {
  return collections[input.model].map((doc) => ({ ...doc }));
}

/** La colección viva de ese modelo (para los stores que extienden este, como helpers/renewalCaptureStore.ts). */
export function collectionOf(input: DocsOfInput): FakeNumberedDoc[] {
  return collections[input.model];
}

/** Dentro de una transacción, guarda cómo deshacer la escritura (abort); fuera, no hace nada. */
export function trackUndo(input: TrackUndoInput): void {
  input.session?.undo.push(input.undo);
}

/** La escritura `call` de `model` truena (cuenta desde 1, todas las escrituras de ese modelo). */
export function failOn(input: FailOnInput): void {
  failure = input;
}

/** BD vacía, sin fallos ni registros. */
export function resetCreditNumberMigrationDb(): void {
  for (const docs of Object.values(collections)) docs.length = 0;
  migrationWrites.length = 0;
  sessions.length = 0;
  writeCounts.clear();
  failure = null;
}
