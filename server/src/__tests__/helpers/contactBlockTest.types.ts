// Types de la BD falsa del bloqueo de contactos (spec-35, helpers/contactBlockStore.ts) y de sus tests.
import type { Schema, Types } from 'mongoose';
import type { LiveActor } from '../../types/changeActor.types.js';
import type { ContactBlockAction, ContactBlockReason, ContactBlockSource } from '../../types/contactBlock.types.js';
import type { FunnelLeadLean } from '../../types/funnel.types.js';

/** Un bloqueo guardado (uno por teléfono), como lo deja Mongo. */
export type ContactBlockDocFixture = {
  _id: Types.ObjectId;
  waId: string;
  active: boolean;
  reason: ContactBlockReason;
  source: ContactBlockSource;
  blockedAt: Date;
  lastNeutralReplyAt: Date | null;
  lastAttentionAt: Date | null;
};

/** Un bloqueo, desbloqueo o marca de atención del historial, como lo deja Mongo. */
export type ContactBlockChangeDocFixture = {
  _id: Types.ObjectId;
  waId: string;
  action: ContactBlockAction;
  reason: ContactBlockReason;
  source?: ContactBlockSource;
  note: string | null;
  actor: LiveActor;
  at: Date;
};

/** Lo que se crea en el historial (sin `_id`). */
export type ContactBlockChangeCreateFixture = Omit<ContactBlockChangeDocFixture, '_id'>;

/** Condición sobre una fecha que puede faltar: sin poner, hasta (`$lte`), desde (`$gte`) o puesta (`$ne: null`). */
export type ContactBlockDateConditionFixture = null | { $lte: Date } | { $gte: Date } | { $ne: null };

/**
 * Los filtros que usa contactBlock.service (y la limpieza de spec-34) sobre `ContactBlock`, incluido el `$or` (del
 * tope de 24 h, de las tarjetas y del `$match` del aviso), que lleva otros filtros adentro.
 */
export type ContactBlockFilterFixture = {
  waId?: string | { $in: readonly string[] };
  active?: boolean | { $ne: boolean };
  source?: ContactBlockSource;
  blockedAt?: { $gte: Date };
  lastNeutralReplyAt?: ContactBlockDateConditionFixture;
  lastAttentionAt?: ContactBlockDateConditionFixture;
  $or?: ContactBlockFilterFixture[];
};

/** Opciones de `findOneAndUpdate`: devolver el documento de antes (`returnDocument: 'before'`, el default de Mongo) o el de después (`returnDocument: 'after'`). */
export type ContactBlockFindOneAndUpdateOptionsFixture = { returnDocument?: 'before' | 'after' };

/** Lo que la BD falsa lee del pipeline del aviso: el `$match` y el tope de la lista del `$facet`. */
export type AutoBlockNoticeStageFixture = {
  $match?: ContactBlockFilterFixture;
  $facet?: { blocks: { $limit?: number }[] };
};

/** El `$set` de las escrituras sobre `ContactBlock`. */
export type ContactBlockUpdateFixture = { $set: Partial<Omit<ContactBlockDocFixture, '_id' | 'waId'>> };

/** Opciones de `updateOne` (solo el upsert del bloqueo). */
export type ContactBlockUpdateOptionsFixture = { upsert?: boolean };

/** Filtro del historial: por las formas del teléfono. */
export type ContactBlockChangeFilterFixture = { waId: { $in: readonly string[] } };

/** Entrada de `matchesBlock`. */
export type MatchesBlockInput = {
  doc: ContactBlockDocFixture;
  filter: ContactBlockFilterFixture;
};

/** Entrada de `blocksMatching`: el filtro. */
export type BlocksMatchingInput = {
  filter: ContactBlockFilterFixture;
};

/** Entrada de `matchesDate`: la fecha guardada y la condición del filtro (sin condición, cualquiera cumple). */
export type MatchesDateInput = {
  value: Date | null;
  condition: ContactBlockDateConditionFixture | undefined;
};

/** Entrada de `noticeRows`: el pipeline del aviso. */
export type NoticeRowsInput = {
  pipeline: readonly AutoBlockNoticeStageFixture[];
};

/** Entrada de `noticeAtOf`: el bloqueo del aviso. */
export type NoticeAtOfInput = {
  doc: ContactBlockDocFixture;
};

/** Entrada de `summaryOf`: el bloqueo guardado. */
export type SummaryOfInput = {
  doc: ContactBlockDocFixture;
};

/** Entrada de `insertUpserted`: el teléfono del filtro y el `$set` del upsert. */
export type InsertUpsertedInput = {
  waId: string;
  update: ContactBlockUpdateFixture;
};

/** Entrada de `givenContactBlock`: el bloqueo a sembrar (lo que falte, como lo deja "Bloquear" del panel). */
export type GivenContactBlockInput = {
  waId: string;
  active?: boolean;
  reason?: ContactBlockReason;
  source?: ContactBlockSource;
  blockedAt?: Date;
  lastNeutralReplyAt?: Date | null;
  lastAttentionAt?: Date | null;
};

/** Entrada de `storedContactBlock`. */
export type StoredContactBlockInput = {
  waId: string;
};

/** Entrada de `givenLeadForBlock`: cómo está la persona del embudo antes del bloqueo y cómo la lee la ficha después. */
export type GivenLeadForBlockInput = {
  before: FunnelLeadLean;
  after: FunnelLeadLean;
};

/** Entrada de `actorFieldsOf` (changeActor.test.ts): el schema de un historial. */
export type ActorFieldsOfInput = {
  schema: Schema;
};

/** Entrada de `givenMarked` (funnelBlockAttention.routes.test.ts): el teléfono y cuándo lo marcó la detección. */
export type GivenMarkedInput = {
  waId: string;
  at: Date;
};
