// Tests del logger estructurado y de toSafeErrorFields (spec-00 F6a, Tests 1–3). Regla de negocio:
// "ni token, ni headers, ni teléfono completo en logs" (CLAUDE.md §18/§22). El logger es real: solo se
// captura lo que escribe en process.stdout / process.stderr (el sumidero), no se mockea el logger.
// toSafeErrorFields se prueba con un error de axios REAL (petición a un HTTP local que responde 401).
import http from 'http';
import type { Server } from 'http';
import axios from 'axios';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../utils/logger.js';
import { toSafeErrorFields } from '../utils/safeError.js';

/** Credencial y teléfono ficticios que jamás deben aparecer en una línea de log. */
const SECRET_TOKEN = 'EAAG-test-token-must-not-leak';
const FULL_PHONE = '5215512345678';

type ParsedLine = Record<string, unknown>;

let stdoutLines: string[] = [];
let stderrLines: string[] = [];

/** Captura cada `write` del stream (el logger escribe una línea por llamada). */
function captureStream(stream: NodeJS.WriteStream, sink: () => string[]): void {
  vi.spyOn(stream, 'write').mockImplementation((chunk: string | Uint8Array) => {
    sink().push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
}

/** Narrowing real del resultado de `JSON.parse` (que es `any`): solo un objeto plano es una línea de log (R24). */
function isRecord(value: unknown): value is ParsedLine {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLine(line: string): ParsedLine {
  const parsed: unknown = JSON.parse(line);
  if (!isRecord(parsed)) throw new Error('La línea de log no es un objeto JSON');
  return parsed;
}

/** La única línea escrita a stderr, ya parseada. */
function onlyStderrLine(): ParsedLine {
  expect(stderrLines).toHaveLength(1);
  return parseLine(stderrLines[0]);
}

beforeEach(() => {
  stdoutLines = [];
  stderrLines = [];
  captureStream(process.stdout, () => stdoutLines);
  captureStream(process.stderr, () => stderrLines);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('logger · formato (test 1)', () => {
  it('una llamada = una línea JSON terminada en \\n con level, time ISO, module, message y los fields', () => {
    createLogger('media').info('descarga lista', { mediaId: 'm-1', bytes: 42 });

    expect(stdoutLines).toHaveLength(1);
    expect(stdoutLines[0].endsWith('\n')).toBe(true);
    expect(stdoutLines[0].trimEnd().includes('\n')).toBe(false);
    const line = parseLine(stdoutLines[0]);
    expect(line).toMatchObject({ level: 'info', module: 'media', message: 'descarga lista', mediaId: 'm-1', bytes: 42 });
    expect(typeof line.time).toBe('string');
    expect(new Date(String(line.time)).toISOString()).toBe(line.time);
  });

  it.each([
    ['debug', 'stdout'],
    ['info', 'stdout'],
    ['warn', 'stderr'],
    ['error', 'stderr']
  ] as const)('%s → %s', (level, expectedStream) => {
    createLogger('api')[level]('mensaje');
    const [target, other] = expectedStream === 'stdout' ? [stdoutLines, stderrLines] : [stderrLines, stdoutLines];
    expect(target).toHaveLength(1);
    expect(other).toHaveLength(0);
    expect(parseLine(target[0]).level).toBe(level);
  });
});

describe('logger · redacción (test 2)', () => {
  it('claves sensibles anidadas y con mayúsculas mezcladas → [REDACTED], sin el valor', () => {
    createLogger('api').error('fallo', {
      request: { headers: { Authorization: SECRET_TOKEN, COOKIE: SECRET_TOKEN } },
      items: [{ Access_Token: SECRET_TOKEN }, { nested: { PassWord: SECRET_TOKEN, SECRET: SECRET_TOKEN, token: SECRET_TOKEN } }]
    });

    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
    expect(onlyStderrLine()).toMatchObject({
      request: { headers: { Authorization: '[REDACTED]', COOKIE: '[REDACTED]' } },
      items: [{ Access_Token: '[REDACTED]' }, { nested: { PassWord: '[REDACTED]', SECRET: '[REDACTED]', token: '[REDACTED]' } }]
    });
  });

  it('"Bearer <x>" dentro de un string (mensaje o field) → "Bearer [REDACTED]"', () => {
    createLogger('media').error(`header usado: Bearer ${SECRET_TOKEN}`, { detail: `retry with Bearer ${SECRET_TOKEN} please` });

    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
    const line = onlyStderrLine();
    expect(line.message).toBe('header usado: Bearer [REDACTED]');
    expect(line.detail).toBe('retry with Bearer [REDACTED] please');
  });

  it(`teléfono ${FULL_PHONE} (en mensaje, field string y field numérico) → termina en 5678 y nunca completo`, () => {
    createLogger('api').warn(`webhook de ${FULL_PHONE}`, { waId: FULL_PHONE, waIdNumber: Number(FULL_PHONE) });

    expect(stderrLines[0]).not.toContain(FULL_PHONE);
    const line = onlyStderrLine();
    for (const value of [line.message, line.waId, line.waIdNumber]) {
      expect(String(value).endsWith('5678')).toBe(true);
    }
  });

  it('un objeto con ciclo no truena y la línea se escribe', () => {
    const cyclic: Record<string, unknown> = { name: 'nodo' };
    cyclic.self = cyclic;

    expect(() => createLogger('api').error('ciclo', { cyclic })).not.toThrow();
    expect(onlyStderrLine().module).toBe('api');
  });

  it('bytes de imagen (Buffer) nunca se vuelcan en la línea (§18)', () => {
    const imageBytes = Buffer.from('IMAGE-BYTES-MARKER-must-not-leak');
    createLogger('media').error('imagen', { image: imageBytes });

    expect(stderrLines[0]).not.toContain('IMAGE-BYTES-MARKER');
    expect(stderrLines[0]).not.toContain(imageBytes.toString('base64'));
  });
});

describe('logger · redacción ampliada (F6a2, R22)', () => {
  it.each(['accessToken', 'apiKey', 'x-api-key', 'x-hub-signature-256', 'X_API_KEY', 'X-Hub-Signature-256', 'client_secret'])(
    'clave %j (contiene token/apikey/signature/secret, sin importar mayúsculas ni -/_) → [REDACTED]',
    (key) => {
      createLogger('api').error('fallo', { nested: { [key]: SECRET_TOKEN } });

      expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
      expect(onlyStderrLine().nested).toEqual({ [key]: '[REDACTED]' });
    }
  );

  it('claves inocentes que no contienen esas palabras siguen visibles (message, status, keyword)', () => {
    createLogger('api').error('fallo', { detail: { message: 'texto visible', status: 401, keyword: 'palabra-visible' } });

    expect(onlyStderrLine().detail).toEqual({ message: 'texto visible', status: 401, keyword: 'palabra-visible' });
  });

  it('URL con access_token=abc&x=1 → sin abc y conserva x=1', () => {
    createLogger('media').error('fallo', { url: 'https://graph.example/v0.0/media?access_token=abc&x=1' });

    const url = String(onlyStderrLine().url);
    expect(url).not.toContain('abc');
    expect(url).toContain('x=1');
  });

  it('token= en la query (también en el message) → el valor no aparece y el resto de la URL se conserva', () => {
    createLogger('media').error(`GET https://graph.example/x?x=1&token=${SECRET_TOKEN}#frag`);

    const message = String(onlyStderrLine().message);
    expect(message).not.toContain(SECRET_TOKEN);
    expect(message).toContain('x=1');
    expect(message).toContain('#frag');
  });
});

describe('toSafeErrorFields (test 3)', () => {
  let metaServer: Server;
  let metaUrl = '';

  beforeAll(async () => {
    metaServer = http.createServer((_req, res) => {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Invalid OAuth access token', code: 190 } }));
    });
    await new Promise<void>((resolve) => metaServer.listen(0, '127.0.0.1', () => resolve()));
    const address = metaServer.address();
    if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
    metaUrl = `http://127.0.0.1:${address.port}/v0.0/media-id`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => metaServer.close(() => resolve()));
  });

  /** Error REAL de axios: petición con Authorization a un "Meta" local que responde 401. */
  async function realAxiosError(): Promise<unknown> {
    try {
      await axios.get(metaUrl, { headers: { Authorization: `Bearer ${SECRET_TOKEN}` } });
    } catch (err) {
      return err;
    }
    throw new Error('Se esperaba que axios fallara con 401');
  }

  it('error de axios con config.headers.Authorization → sin token, sin config/headers/request/URL; conserva status', async () => {
    const err = await realAxiosError();
    expect(axios.isAxiosError(err) && err.config?.headers.Authorization).toBe(`Bearer ${SECRET_TOKEN}`);

    const safe = toSafeErrorFields(err);
    const serialized = JSON.stringify(safe);
    expect(serialized).not.toContain(SECRET_TOKEN);
    expect(serialized).not.toContain(metaUrl);
    expect(Object.keys(safe).every((key) => ['name', 'message', 'status', 'code'].includes(key))).toBe(true);
    expect(safe.status).toBe(401);
    expect(typeof safe.name).toBe('string');
    expect(typeof safe.message).toBe('string');
  });

  it('Error común → { name, message } (+ code si lo trae)', () => {
    expect(toSafeErrorFields(new TypeError('boom'))).toEqual({ name: 'TypeError', message: 'boom' });
    const withCode = Object.assign(new Error('no existe'), { code: 'ENOENT' });
    expect(toSafeErrorFields(withCode)).toEqual({ name: 'Error', message: 'no existe', code: 'ENOENT' });
  });

  it.each(['texto lanzado', 42, null, undefined, { token: SECRET_TOKEN }])('valor no-Error %j → { name, message } strings, sin volcar el objeto', (thrown) => {
    const safe = toSafeErrorFields(thrown);
    expect(Object.keys(safe).sort()).toEqual(['message', 'name']);
    expect(typeof safe.name).toBe('string');
    expect(typeof safe.message).toBe('string');
    expect(JSON.stringify(safe)).not.toContain(SECRET_TOKEN);
  });
});
