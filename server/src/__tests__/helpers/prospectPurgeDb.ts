// BD falsa de la limpieza de prospectos inactivos (spec-34), al estilo de creditPaymentStore: una lista por colección y
// la semántica de Mongo de SOLO las consultas que usan services/prospectPurge*.service.ts (filtro de conversación
// inactiva con su tanda por `_id` y su reclamo, `$in` de teléfonos con lo que cada búsqueda agrega, `distinct`,
// `deleteMany`, `exists`, el upsert con `$setOnInsert` del registro y los nombres del catálogo). Los `vi.mock` están en
// setup/prospectPurge.setup.ts. Este archivo NO importa código de la app (solo types) y no calcula esperados.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type { ProspectArchiveRecord } from '../../types/prospectPurge.types.js';
import type {
  GivenConversationInput,
  GivenMessageInput,
  MatchesConversationInput,
  MatchesWaIdInput,
  PurgeCollections,
  PurgeConversationFilter,
  PurgeNamedDoc,
  PurgeWaIdFilter,
  PurgeWaIdKey,
  PurgeWaIdLookupInput,
  PurgeWaIdRow
} from './prospectPurgeTest.types.js';

/** Las colecciones; cada caso arranca vacío (`resetPurgeDb`). */
export const purgeDb: PurgeCollections = {
  conversations: [], clienteCreditos: [], credits: [], paymentProofs: [], renewals: [], adReferrals: [], stageChanges: [],
  prospects: [], leads: [], messages: [], metaEvents: [], touches: [], visitChanges: [], verificationAttempts: [], circles: [], states: [], cities: [], archives: []
};

/** El estado del documento cumple el del filtro: igual, distinto (`$ne`) o sin filtro de estado. */
function matchesStatus(input: MatchesWaIdInput): boolean {
  const { doc, filter } = input;
  if (filter.status === undefined) return true;
  return typeof filter.status === 'string' ? doc.status === filter.status : doc.status !== filter.status.$ne;
}

/** La etapa del documento cumple alguna cláusula del `$or` (la etapa, o Perdido con la de antes), o no hay `$or`. */
function matchesLeadStage(input: MatchesWaIdInput): boolean {
  const { doc, filter } = input;
  if (!filter.$or) return true;
  return filter.$or.some((clause) => {
    const stageOk = typeof clause.stage === 'string' ? doc.stage === clause.stage : clause.stage.$in.includes(doc.stage ?? '');
    return stageOk && (!clause.stageBeforeLost || clause.stageBeforeLost.$in.includes(doc.stageBeforeLost ?? ''));
  });
}

/** El documento cumple el filtro por teléfonos y lo que le agrega cada búsqueda (como Mongo). */
function matchesWaIdFilter(input: MatchesWaIdInput): boolean {
  const { doc, filter } = input;
  const checks = [
    filter.waId.$in.includes(doc.waId),
    !filter.outcome || filter.outcome.$in.includes(doc.outcome ?? ''),
    matchesStatus(input),
    matchesLeadStage(input),
    filter.direction === undefined || doc.direction === filter.direction,
    !filter.createdAt || (doc.createdAt !== undefined && doc.createdAt > filter.createdAt.$gt),
    !filter['metadata.template'] || (doc.metadata?.template ?? null) !== null,
    !filter.mediaUrl || typeof doc.mediaUrl === 'string'
  ];
  return checks.every(Boolean);
}

/** La conversación cumple el filtro de inactiva, la tanda (`_id` > último) o el reclamo (como Mongo). */
function matchesConversation(input: MatchesConversationInput): boolean {
  const { doc, filter } = input;
  const id = filter._id;
  const dateClause = (value: Date | null, clause: null | { $lte: Date }): boolean =>
    clause === null ? value === null : value !== null && value <= clause.$lte;
  const checks = [
    id === undefined || (id instanceof Types.ObjectId ? doc._id.equals(id) : doc._id.toHexString() > id.$gt.toHexString()),
    doc.lastUserInteractionAt <= filter.lastUserInteractionAt.$lte,
    !filter.$or || filter.$or.some((clause) => dateClause(doc.lastTeamMessageAt, clause.lastTeamMessageAt)),
    !('attention' in filter) || doc.attention === null,
    !filter.clienteVerificado || doc.clienteVerificado !== filter.clienteVerificado.$ne,
    !filter.$and || filter.$and.every((group) => group.$or.some((clause) => dateClause(doc.purgeClaimedUntil, clause.purgeClaimedUntil)))
  ];
  return checks.every(Boolean);
}

/** Resultado de `.lean()` como promesa (la cadena de Mongoose termina ahí). */
function leanOf<TResult>(result: TResult): { lean: () => Promise<TResult> } {
  return { lean: () => Promise.resolve(result) };
}

/** `find(...).sort({ _id: 1 }).limit(n).lean()` de las conversaciones. */
function findConversations(filter: PurgeConversationFilter) {
  const found = purgeDb.conversations
    .filter((doc) => matchesConversation({ doc, filter }))
    .sort((a, b) => a._id.toHexString().localeCompare(b._id.toHexString()));
  const chain = {
    sort: () => chain,
    limit: (count: number) => leanOf(found.slice(0, count).map((doc) => ({ ...doc })))
  };
  return chain;
}

/** Modelo falso de `Conversation`: búsqueda por tandas, reclamo con lease y borrado condicional. */
export const fakeConversationModule = {
  Conversation: {
    find: vi.fn(findConversations),
    findOneAndUpdate: vi.fn((filter: PurgeConversationFilter, update: { $set: { purgeClaimedUntil: Date } }) => {
      const doc = purgeDb.conversations.find((candidate) => matchesConversation({ doc: candidate, filter }));
      if (doc) doc.purgeClaimedUntil = update.$set.purgeClaimedUntil;
      return leanOf(doc ? { _id: doc._id } : null);
    }),
    deleteOne: vi.fn((filter: PurgeConversationFilter) => {
      const deletedCount = removeWhere(purgeDb.conversations, (doc) => matchesConversation({ doc, filter }));
      return Promise.resolve({ acknowledged: true, deletedCount });
    })
  }
};

/** Las colecciones que se buscan y se borran por teléfono. */
const WA_ID_KEYS = [
  'clienteCreditos', 'credits', 'paymentProofs', 'renewals', 'adReferrals', 'stageChanges',
  'prospects', 'leads', 'messages', 'metaEvents', 'touches', 'visitChanges', 'verificationAttempts'
] as const;

/** Las filas de una colección por teléfono, vistas con los campos que pueden filtrar. */
function rowsOf(key: PurgeWaIdKey): PurgeWaIdRow[] {
  return purgeDb[key];
}

/** Quita de la lista (en su lugar) las filas que cumplen; regresa cuántas quitó. */
function removeWhere<TRow>(rows: TRow[], matches: (row: TRow) => boolean): number {
  let removed = 0;
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index];
    if (row !== undefined && matches(row)) {
      rows.splice(index, 1);
      removed++;
    }
  }
  return removed;
}

/** Un modelo que se busca y se borra por teléfono, sobre esa colección. */
function byWaIdModel(key: PurgeWaIdKey) {
  const matching = (filter: PurgeWaIdFilter): PurgeWaIdRow[] => rowsOf(key).filter((doc) => matchesWaIdFilter({ doc, filter }));
  return {
    distinct: vi.fn((field: 'waId' | 'mediaUrl', filter: PurgeWaIdFilter) =>
      Promise.resolve([...new Set(matching(filter).map((doc) => doc[field]))])),
    find: vi.fn((filter: PurgeWaIdFilter) => leanOf(matching(filter))),
    findOne: vi.fn((filter: PurgeWaIdFilter) => leanOf(matching(filter)[0] ?? null)),
    exists: vi.fn((filter: PurgeWaIdFilter) => Promise.resolve(matching(filter).length > 0 ? { _id: new Types.ObjectId() } : null)),
    deleteMany: vi.fn((filter: PurgeWaIdFilter) =>
      Promise.resolve({ acknowledged: true, deletedCount: removeWhere(rowsOf(key), (doc) => matchesWaIdFilter({ doc, filter })) }))
  };
}

/** Un catálogo de nombres de cobertura: `find({ _id: { $in } })` y `findById`. */
function namedModel(key: 'circles' | 'states' | 'cities') {
  const byId = (id: string): PurgeNamedDoc | undefined => purgeDb[key].find((doc) => doc._id.toHexString() === id);
  return {
    find: vi.fn((filter: { _id: { $in: string[] } }) => leanOf(filter._id.$in.flatMap((id) => byId(id) ?? []))),
    findById: vi.fn((id: Types.ObjectId) => leanOf(byId(id.toHexString()) ?? null))
  };
}

/** Los módulos falsos de los modelos que lee o borra la limpieza (los `vi.mock` de setup/prospectPurge.setup.ts). */
export const fakePurgeModules = {
  clienteCredito: { ClienteCredito: byWaIdModel('clienteCreditos') },
  credit: { Credit: byWaIdModel('credits') },
  paymentProof: { PaymentProof: byWaIdModel('paymentProofs') },
  renewal: { RenewalAppointment: byWaIdModel('renewals') },
  adReferral: { AdReferral: byWaIdModel('adReferrals') },
  stageChange: { FunnelStageChange: byWaIdModel('stageChanges') },
  prospect: { Prospect: byWaIdModel('prospects') },
  funnelLead: { FunnelLead: byWaIdModel('leads') },
  message: { Message: byWaIdModel('messages') },
  metaEvent: { MetaConversionEvent: byWaIdModel('metaEvents') },
  campaignTouch: { CampaignTouch: byWaIdModel('touches') },
  // spec-45: el historial de cambios de su cita (Reagendar) se borra con la persona.
  visitChange: { ProspectVisitChange: byWaIdModel('visitChanges') },
  verificationAttempt: { ClienteVerificationAttempt: byWaIdModel('verificationAttempts') },
  coverageCircle: { CoverageCircle: namedModel('circles') },
  coverageState: { CoverageState: namedModel('states') },
  coverageCity: { CoverageCity: namedModel('cities') },
  prospectArchive: {
    ProspectArchive: {
      updateOne: vi.fn((filter: { conversationId: Types.ObjectId }, update: { $setOnInsert: ProspectArchiveRecord }) => {
        const exists = purgeDb.archives.some((archive) => archive.conversationId.equals(filter.conversationId));
        if (!exists) purgeDb.archives.push({ ...update.$setOnInsert });
        return Promise.resolve({ acknowledged: true, matchedCount: exists ? 1 : 0, upsertedCount: exists ? 0 : 1 });
      })
    }
  }
};

/** Cada caso arranca con todas las colecciones vacías. */
export function resetPurgeDb(): void {
  for (const rows of Object.values(purgeDb)) rows.length = 0;
}

/** Guarda una conversación como la deja la app: sin mensaje del equipo, sin asesor, no cliente, sin reclamo. */
export function givenConversation(input: GivenConversationInput): void {
  purgeDb.conversations.push({
    _id: new Types.ObjectId(),
    createdAt: input.lastUserInteractionAt,
    lastTeamMessageAt: null,
    attention: null,
    clienteVerificado: false,
    purgeClaimedUntil: null,
    ...input
  });
}

/** Guarda un mensaje (sin archivo ni plantilla, salvo que el caso los dé). */
export function givenMessage(input: GivenMessageInput): void {
  purgeDb.messages.push({ mediaUrl: null, metadata: null, createdAt: new Date('2026-10-01T16:00:00.000Z'), ...input });
}

/** ¿Sigue la conversación de ese teléfono? */
export function hasConversation(input: PurgeWaIdLookupInput): boolean {
  return purgeDb.conversations.some((doc) => doc.waId === input.waId);
}

/** Cuántos documentos quedan de ese teléfono en cada colección por teléfono (las que no tienen nada no salen). */
export function leftoversOf(input: PurgeWaIdLookupInput): Record<string, number> {
  const counts = [
    ['conversations', purgeDb.conversations.filter((doc) => doc.waId === input.waId).length] as const,
    ...WA_ID_KEYS.map((key) => [key, rowsOf(key).filter((doc) => doc.waId === input.waId).length] as const)
  ];
  return Object.fromEntries(counts.filter(([, count]) => count > 0));
}
