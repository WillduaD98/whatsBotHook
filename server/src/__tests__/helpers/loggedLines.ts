// Lectura de lo que el logger escribió durante un test (una línea JSON por evento; `warn` y `error` van a stderr;
// `info`, a stdout). Requiere que el test haya espiado `process.stderr.write` / `process.stdout.write` (vi.spyOn).
import { vi } from 'vitest';
import type { JsonBody } from './broadcastTest.types.js';
import { parseJson } from './json.js';
import type { LoggedLevelInput } from './loggedLines.types.js';

/** Las líneas de ese nivel que escribió el logger en stderr, ya parseadas (spec-08: también `warn`). */
export function loggedLinesAt(input: LoggedLevelInput): JsonBody[] {
  return vi.mocked(process.stderr.write).mock.calls
    .map(([chunk]) => parseJson(String(chunk)))
    .filter((line) => line.level === input.level);
}

/**
 * Las líneas `info` que escribió el logger en stdout, ya parseadas (movida de metaEventsWorker.service.test.ts en
 * spec-29 para no duplicarla). Requiere que el test haya espiado `process.stdout.write`.
 */
export function loggedInfoLines(): JsonBody[] {
  return vi.mocked(process.stdout.write).mock.calls.map(([chunk]) => parseJson(String(chunk)));
}

/** Las líneas `error` que escribió el logger en stderr, ya parseadas. */
export function loggedErrors(): JsonBody[] {
  return loggedLinesAt({ level: 'error' });
}
