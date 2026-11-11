// Piezas que usan las fábricas de `vi.mock` de los tests de broadcast (spec-00-F1 T8a/T8c; partido en spec-01 0c R34).
// Este archivo NO importa código de la app: las fábricas de `vi.mock` lo cargan con `import()` dinámico mientras
// se resuelven los mocks, y un import de la app aquí lo cargaría antes de tiempo.
// - Una BD falsa para `Conversation.find`: guarda los filtros que recibe y devuelve los destinatarios del caso.
// - `config/paths` apuntando a un tmp dir real: nunca se escribe en directorios del repo.
// Los imports de types de la app son `import type` (se borran al compilar): no cargan código de la app.
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { BroadcastAudienceFilter } from '../../types/broadcast.types.js';
import type { RecipientRow } from './broadcastTest.types.js';

/** Query falsa encadenable y "thenable": tolera `.select()`, `.lean()` y `.exec()` en cualquier orden. */
type FakeQuery = {
  select: () => FakeQuery;
  lean: () => FakeQuery;
  exec: () => Promise<RecipientRow[]>;
  then: Promise<RecipientRow[]>['then'];
};

/**
 * Estado de la BD falsa: lo que devolverá la próxima búsqueda, los filtros recibidos y, si `failure` está
 * puesto, el error con el que la búsqueda falla (BD caída: falla nuestra → 500).
 */
export const fakeDb: { recipients: RecipientRow[]; filters: BroadcastAudienceFilter[]; failure: Error | null } = {
  recipients: [],
  filters: [],
  failure: null
};

function makeQuery(result: () => Promise<RecipientRow[]>): FakeQuery {
  const query: FakeQuery = {
    select: () => query,
    lean: () => query,
    exec: result,
    then: (onFulfilled, onRejected) => result().then(onFulfilled, onRejected)
  };
  return query;
}

/** Reemplazo de `Conversation.find`: registra el filtro y responde con `fakeDb.recipients` (o rechaza con `fakeDb.failure`). */
export function fakeConversationFind(filter: BroadcastAudienceFilter): FakeQuery {
  fakeDb.filters.push(filter);
  const { recipients, failure } = fakeDb;
  return makeQuery(() => (failure ? Promise.reject(failure) : Promise.resolve(recipients)));
}

/**
 * `config/paths` real con `uploadsPath` y `resolveUploadsPath` dentro de un tmp dir nuevo (`<tmp>/public/uploads`).
 * Se usa con el original de `importOriginal()` para conservar el resto de las rutas.
 */
export function withTmpUploads<T extends object>(original: T, prefix: string): T & {
  uploadsPath: string;
  resolveUploadsPath: (...segments: string[]) => string;
} {
  const fixtureRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  const tmpUploads = path.join(fixtureRoot, 'public/uploads');
  return {
    ...original,
    uploadsPath: tmpUploads,
    resolveUploadsPath: (...segments: string[]) => path.join(tmpUploads, ...segments)
  };
}
