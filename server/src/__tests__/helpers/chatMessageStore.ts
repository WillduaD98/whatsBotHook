// BD falsa del historial del chat del panel (spec-49 M7, `Message`) con la semántica de Mongo que usa
// panelMessages.service.listChatPage: `findOne({ _id, waId }).select().lean()` (el cursor, solo de ese chat) y
// `find(filtro).sort().limit().lean()` con el filtro de "anteriores al cursor" en el orden (createdAt, _id). El orden
// de dos ObjectId es el de su texto hexadecimal (mismo largo), como en Mongo. Lo usa clienteModuleMocks (fábrica de
// `Message`); cada caso arranca sin mensajes. Este archivo NO importa código de la app.
import { vi } from 'vitest';
import type {
  ChatFilterMatchInput,
  ChatSortCompareInput,
  FailChatReadInput,
  FakeChatFilter,
  FakeChatMessage,
  FakeChatSort,
  GivenChatMessagesInput,
  OlderClauseMatchInput
} from './clienteModule.types.js';

/** Mensajes guardados. */
const chatMessages: FakeChatMessage[] = [];
/** Error con que falla la siguiente lectura (`null`: no falla). */
let nextReadError: Error | null = null;

/** ¿El documento cumple esa rama del cursor? (fecha menor, o misma fecha e id menor). */
function matchesOlderClause(input: OlderClauseMatchInput): boolean {
  const { doc, clause } = input;
  if (clause.createdAt instanceof Date) {
    return doc.createdAt.getTime() === clause.createdAt.getTime() && clause._id !== undefined && doc._id.toHexString() < clause._id.$lt.toHexString();
  }
  return doc.createdAt.getTime() < clause.createdAt.$lt.getTime();
}

/** ¿El documento entra en el filtro? */
function matchesChatFilter(input: ChatFilterMatchInput): boolean {
  const { doc, filter } = input;
  if (doc.waId !== filter.waId) return false;
  if (filter._id !== undefined && doc._id.toHexString() !== String(filter._id)) return false;
  return filter.$or === undefined || filter.$or.some((clause) => matchesOlderClause({ doc, clause }));
}

/** Compara dos documentos con el orden pedido (fechas por tiempo, ids por su texto hexadecimal). */
function compareBySort(input: ChatSortCompareInput): number {
  for (const [field, direction] of Object.entries(input.sort)) {
    const left = field === '_id' ? input.left._id.toHexString() : input.left.createdAt.getTime();
    const right = field === '_id' ? input.right._id.toHexString() : input.right.createdAt.getTime();
    if (left !== right) return (left < right ? -1 : 1) * direction;
  }
  return 0;
}

/** La lectura resuelve los documentos o falla con el error pendiente. */
function settle<T>(value: T): Promise<T> {
  const error = nextReadError;
  nextReadError = null;
  return error ? Promise.reject(error) : Promise.resolve(value);
}

/** `Message.find(filter).sort(sort).limit(n).lean()`. */
export const chatFind = vi.fn((filter: FakeChatFilter) => ({
  sort: (sort: FakeChatSort) => ({
    limit: (count: number) => ({
      lean: () => settle(chatMessages.filter((doc) => matchesChatFilter({ doc, filter })).sort((left, right) => compareBySort({ left, right, sort })).slice(0, count))
    })
  })
}));

/** `Message.findOne(filter).select(campos).lean()`: el documento que cumple el filtro, o null. */
export const chatFindOne = vi.fn((filter: FakeChatFilter) => ({
  select: () => ({ lean: () => settle(chatMessages.find((doc) => matchesChatFilter({ doc, filter })) ?? null) })
}));

/** Guarda esos mensajes en el chat falso. */
export function givenChatMessages(input: GivenChatMessagesInput): void {
  chatMessages.push(...input.messages);
}

/** La siguiente lectura del chat falla con ese error (Mongo caído). */
export function failNextChatRead(input: FailChatReadInput): void {
  nextReadError = input.error;
}

/** Sin mensajes ni fallas pendientes. */
export function resetChatMessages(): void {
  chatMessages.length = 0;
  nextReadError = null;
  chatFind.mockClear();
  chatFindOne.mockClear();
}
