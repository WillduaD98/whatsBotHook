// BD falsa del bloqueo de contactos (spec-35): `ContactBlock` y `ContactBlockChange` con la semántica de Mongo que
// usan contactBlock.service y la limpieza de spec-34, nada más:
// - `waId` único: el upsert del bloqueo que no encuentra a quién actualizar y choca con uno activo → 11000;
// - escrituras condicionales síncronas (como una sola operación atómica de Mongo): dos al mismo tiempo, solo una cambia;
// - filtros por `waId` (o sus formas con `$in`), `active` (o `$ne`), `source`, `blockedAt.$gte`, las fechas
//   `lastNeutralReplyAt` y `lastAttentionAt` (sin poner, `$lte`, `$gte` o `$ne: null`) y `$or` de esos filtros;
// - el aggregate del aviso (ronda 3): su `$match`, la fecha de lo que pasó (el bloqueo si está activo, la marca si no),
//   los más recientes primero, el total y la lista hasta el `$limit` de su `$facet`.
// Los `vi.mock` van en el setup de cada proyecto. Este archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  ContactBlockChangeCreateFixture,
  ContactBlockChangeDocFixture,
  AutoBlockNoticeStageFixture,
  BlocksMatchingInput,
  ContactBlockChangeFilterFixture,
  ContactBlockDocFixture,
  ContactBlockFilterFixture,
  ContactBlockFindOneAndUpdateOptionsFixture,
  ContactBlockUpdateFixture,
  ContactBlockUpdateOptionsFixture,
  GivenContactBlockInput,
  InsertUpsertedInput,
  MatchesBlockInput,
  MatchesDateInput,
  NoticeAtOfInput,
  NoticeRowsInput,
  StoredContactBlockInput,
  SummaryOfInput
} from './contactBlockTest.types.js';

const storedBlocks: ContactBlockDocFixture[] = [];
const storedChanges: ContactBlockChangeDocFixture[] = [];

/** Lo guardado: los bloqueos (uno por teléfono) y el historial, en orden de creación. */
export const contactBlockDb = { blocks: storedBlocks, changes: storedChanges };

/** `waId` igual, o entre las formas del `$in`. */
function matchesWaId(input: MatchesBlockInput): boolean {
  const { doc, filter } = input;
  if (filter.waId === undefined) return true;
  return typeof filter.waId === 'string' ? doc.waId === filter.waId : filter.waId.$in.includes(doc.waId);
}

/** `active` igual, o distinto del `$ne`. */
function matchesActive(input: MatchesBlockInput): boolean {
  const { doc, filter } = input;
  if (filter.active === undefined) return true;
  return typeof filter.active === 'boolean' ? doc.active === filter.active : doc.active !== filter.active.$ne;
}

/** Una fecha que puede faltar contra su condición: sin poner (`null`), hasta, desde, o puesta (`$ne: null`). */
function matchesDate(input: MatchesDateInput): boolean {
  const { value, condition } = input;
  if (condition === undefined) return true;
  if (condition === null) return value === null;
  if (value === null) return false;
  if ('$lte' in condition) return value.getTime() <= condition.$lte.getTime();
  if ('$gte' in condition) return value.getTime() >= condition.$gte.getTime();
  return true;
}

/** Los campos sueltos del filtro (sin el `$or`). */
function matchesFields(input: MatchesBlockInput): boolean {
  const { doc, filter } = input;
  const sourceOk = filter.source === undefined || doc.source === filter.source;
  const sinceOk = filter.blockedAt === undefined || doc.blockedAt.getTime() >= filter.blockedAt.$gte.getTime();
  const neutralOk = matchesDate({ value: doc.lastNeutralReplyAt, condition: filter.lastNeutralReplyAt });
  const attentionOk = matchesDate({ value: doc.lastAttentionAt, condition: filter.lastAttentionAt });
  return matchesWaId(input) && matchesActive(input) && sourceOk && sinceOk && neutralOk && attentionOk;
}

/** El bloqueo cumple el filtro (solo las condiciones que usa la app): sus campos y, si trae `$or`, alguna de sus ramas. */
function matchesBlock(input: MatchesBlockInput): boolean {
  const { doc, filter } = input;
  const orOk = filter.$or === undefined || filter.$or.some((branch) => matchesBlock({ doc, filter: branch }));
  return matchesFields(input) && orOk;
}

/** Los bloqueos que cumplen el filtro. */
function blocksMatching(input: BlocksMatchingInput): ContactBlockDocFixture[] {
  return contactBlockDb.blocks.filter((doc) => matchesBlock({ doc, filter: input.filter }));
}

/** Lo que proyecta `CONTACT_BLOCK_SUMMARY_PROJECTION` del service. */
function summaryOf(input: SummaryOfInput) {
  const { doc } = input;
  return { waId: doc.waId, active: doc.active, reason: doc.reason, source: doc.source, blockedAt: doc.blockedAt, lastAttentionAt: doc.lastAttentionAt };
}

/** La fecha de lo que pasó para el aviso: el bloqueo si está activo, la marca de atención si no. */
function noticeAtOf(input: NoticeAtOfInput): number {
  const { doc } = input;
  return (doc.active ? doc.blockedAt : (doc.lastAttentionAt ?? doc.blockedAt)).getTime();
}

/** La fila única del aviso: los que cumplen el `$match`, los más recientes primero; el total y la lista hasta el tope. */
function noticeRows(input: NoticeRowsInput) {
  const filter = input.pipeline.find((stage) => stage.$match)?.$match ?? {};
  const max = input.pipeline.find((stage) => stage.$facet)?.$facet?.blocks.find((step) => step.$limit !== undefined)?.$limit;
  const sorted = blocksMatching({ filter }).sort((a, b) => noticeAtOf({ doc: b }) - noticeAtOf({ doc: a }) || a.waId.localeCompare(b.waId));
  const total = sorted.length === 0 ? [] : [{ count: sorted.length }];
  return [{ total, blocks: sorted.slice(0, max).map((doc) => summaryOf({ doc })) }];
}

/** El upsert que no encontró a quién actualizar: crea el bloqueo, o 11000 si ese teléfono ya existe (`waId` único). */
function insertUpserted(input: InsertUpsertedInput) {
  const { waId, update } = input;
  if (contactBlockDb.blocks.some((doc) => doc.waId === waId)) return Promise.reject(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
  const { active = true, reason = 'CLIENTE_MOROSO', source = 'PANEL', blockedAt = new Date(), lastNeutralReplyAt = null, lastAttentionAt = null } = update.$set;
  contactBlockDb.blocks.push({ _id: new Types.ObjectId(), waId, active, reason, source, blockedAt, lastNeutralReplyAt, lastAttentionAt });
  return Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
}

/** Actualiza el primero que cumple; si no hay y es upsert, lo crea. */
function updateOneBlock(filter: ContactBlockFilterFixture, update: ContactBlockUpdateFixture, options?: ContactBlockUpdateOptionsFixture) {
  const found = blocksMatching({ filter })[0];
  if (found) {
    Object.assign(found, update.$set);
    return Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
  }
  if (!options?.upsert || typeof filter.waId !== 'string') return Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
  return insertUpserted({ waId: filter.waId, update });
}

/** Actualiza el primero que cumple y devuelve el documento de antes, o el de después con `returnDocument: 'after'`; `null` si no hay. */
function findOneAndUpdateBlock(filter: ContactBlockFilterFixture, update: ContactBlockUpdateFixture, options: ContactBlockFindOneAndUpdateOptionsFixture) {
  return {
    lean: () => {
      const found = blocksMatching({ filter })[0];
      if (!found) return Promise.resolve(null);
      const previous = { ...found };
      Object.assign(found, update.$set);
      return Promise.resolve(options.returnDocument === 'after' ? { ...found } : previous);
    }
  };
}

/** Los `vi.fn` del modelo `ContactBlock`. */
export const contactBlockModel = {
  exists: vi.fn((filter: ContactBlockFilterFixture) => {
    const found = blocksMatching({ filter })[0];
    return Promise.resolve(found ? { _id: found._id } : null);
  }),
  updateOne: vi.fn(updateOneBlock),
  findOneAndUpdate: vi.fn(findOneAndUpdateBlock),
  find: vi.fn((filter: ContactBlockFilterFixture, _projection: object) => ({
    lean: () => Promise.resolve(blocksMatching({ filter }).map((doc) => summaryOf({ doc })))
  })),
  aggregate: vi.fn((pipeline: readonly AutoBlockNoticeStageFixture[]) => Promise.resolve(noticeRows({ pipeline }))),
  distinct: vi.fn((_field: 'waId', filter: ContactBlockFilterFixture) => Promise.resolve([...new Set(blocksMatching({ filter }).map((doc) => doc.waId))]))
};

/** Los `vi.fn` del modelo `ContactBlockChange` (solo se crea y se lee). */
export const contactBlockChangeModel = {
  create: vi.fn((doc: ContactBlockChangeCreateFixture) => {
    const saved = { ...doc, _id: new Types.ObjectId() };
    contactBlockDb.changes.push(saved);
    return Promise.resolve(saved);
  }),
  find: vi.fn((filter: ContactBlockChangeFilterFixture) => ({
    sort: (_order: object) => ({
      limit: (max: number) => ({
        lean: () =>
          Promise.resolve(
            contactBlockDb.changes
              .filter((change) => filter.waId.$in.includes(change.waId))
              .map((change, index) => ({ change, index }))
              .sort((a, b) => b.change.at.getTime() - a.change.at.getTime() || b.index - a.index)
              .slice(0, max)
              .map(({ change }) => ({ ...change }))
          )
      })
    })
  }))
};

/** Módulo falso de models/ContactBlock.ts. */
export const fakeContactBlockModule = { ContactBlock: contactBlockModel };

/** Módulo falso de models/ContactBlockChange.ts. */
export const fakeContactBlockChangeModule = { ContactBlockChange: contactBlockChangeModel };

/** Cada caso arranca sin bloqueos ni historial. */
export function resetContactBlockDb(): void {
  contactBlockDb.blocks.length = 0;
  contactBlockDb.changes.length = 0;
  for (const fake of [...Object.values(contactBlockModel), ...Object.values(contactBlockChangeModel)]) fake.mockClear();
}

/**
 * Siembra un bloqueo como lo deja "Bloquear" del panel (activo, por el panel, sin mensaje neutro ni marca todavía). Un
 * desbloqueado con marca de atención (`active: false` + `lastAttentionAt`) es como lo deja la detección (ronda 3).
 */
export function givenContactBlock(input: GivenContactBlockInput): void {
  const { waId, active = true, reason = 'SOSPECHA_FRAUDE', source = 'PANEL', blockedAt = new Date('2026-12-01T18:00:00.000Z') } = input;
  const dates = { lastNeutralReplyAt: input.lastNeutralReplyAt ?? null, lastAttentionAt: input.lastAttentionAt ?? null };
  contactBlockDb.blocks.push({ _id: new Types.ObjectId(), waId, active, reason, source, blockedAt, ...dates });
}

/** El bloqueo guardado de ese teléfono (o `undefined`). */
export function storedContactBlock(input: StoredContactBlockInput): ContactBlockDocFixture | undefined {
  return contactBlockDb.blocks.find((doc) => doc.waId === input.waId);
}
