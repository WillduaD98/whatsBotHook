// Tests de logs seguros en media.service y errorHandler (spec-00 F6a, Tests 4–5). Regla de negocio:
// "ni token, ni headers, ni teléfono completo en logs". Logger, toSafeErrorFields, getMediaUrl, downloadMedia y
// errorHandler son reales; solo se captura lo que se escribe a process.stderr.
// "Meta" es un HTTP local real. getMediaUrl tiene la URL de Graph fija (https://graph.facebook.com), así que el
// transporte de axios se redirige a ese HTTP local con el adapter HTTP real de axios (solo cambia el host;
// headers, status y el error de axios son los reales). Formato del log aprobado por el Arquitecto:
// { level, time, module, message, method?, path?, error: { name, message, status?, code? } }.
import axios from 'axios';
import type { AxiosAdapter } from 'axios';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno de prueba y dotenv neutralizado: setup/app.setup.ts (proyecto vitest "app", spec-03c).
/**
 * Token ficticio de WhatsApp: si aparece en stderr, el log filtró la credencial. Sobreescribe el WHATSAPP_TOKEN
 * común del setup porque el esperado busca ESTA marca (antes de importar config/env).
 */
const SECRET_TOKEN = vi.hoisted(() => {
  const token = 'EAAG-whatsapp-test-token-F6A-must-not-leak';
  process.env.WHATSAPP_TOKEN = token;
  return token;
});

// downloadMedia escribe en privateMediaPath: si algún caso llegara a escribir, cae en un tmp dir.
vi.mock('../config/paths.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config/paths.js')>();
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-logs-test-'));
  return { ...original, privateMediaPath: nodePath.join(fixtureRoot, 'private-media') };
});

import fs from 'fs';
import path from 'path';
import { privateMediaPath } from '../config/paths.js';
import { MediaError } from '../errors/MediaErrores.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { downloadMedia, getMediaUrl } from '../services/media.service.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import type { ParsedLogLine } from './helpers/loggedLines.types.js';

const FULL_PHONE = '5215512345678';
const GRAPH_ORIGIN = 'https://graph.facebook.com';

/** Respuestas del "Meta" local por último segmento del path. */
const META_ROUTES: Record<string, { status: number; contentType: string; body: string }> = {
  'media-401': { status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Invalid OAuth access token', code: 190 } }) },
  'media-nourl': { status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm' }) },
  'media-url-number': { status: 200, contentType: 'application/json', body: JSON.stringify({ url: 12345 }) },
  'media-text': { status: 200, contentType: 'text/plain', body: 'no es json' },
  'media-ok': { status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'https://lookaside.example/file' }) },
  // spec-48: Meta anuncia el peso del archivo en `file_size` (bytes).
  'media-size': { status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'https://lookaside.example/file', file_size: 2048 }) },
  'media-size-text': { status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'https://lookaside.example/file', file_size: '2048' }) },
  'download-500': { status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'boom' }) }
};


let metaServer: HttpTestServer;
let metaBase = '';
let appServer: HttpTestServer;
let appBase = '';
let stderrLines: string[] = [];
/** Tiempo máximo con que salió la última consulta a Graph (spec-48: 15 s, una conexión colgada no atora al número). */
let lastGraphTimeout: number | undefined;
const originalAdapter = axios.defaults.adapter;

/** Narrowing real del resultado de `JSON.parse` (que es `any`): solo un objeto plano es una línea de log (R24). */
function isRecord(value: unknown): value is ParsedLogLine {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseLine(line: string): ParsedLogLine {
  const parsed: unknown = JSON.parse(line);
  if (!isRecord(parsed)) throw new Error('La línea de log no es un objeto JSON');
  return parsed;
}

/** App mínima: errorHandler real detrás de rutas que fallan como en producción. */
function buildErrorApp(): express.Express {
  const app = express();
  // Un 500 con el error real de axios (lleva config.headers.Authorization con el token).
  app.get('/api/media/:filename', async (_req, _res, next) => {
    try {
      await axios.get(`${metaBase}/v0.0/media-401`, { headers: { Authorization: `Bearer ${SECRET_TOKEN}` } });
    } catch (err) {
      next(err);
    }
  });
  app.get('/api/domain/:filename', (_req, _res, next) => next(new MediaError({ mediaCode: 'MEDIA_NOT_FOUND' })));
  app.use(errorHandler);
  return app;
}

beforeAll(async () => {
  metaServer = await startHttpTestServer({
    handler: (req, res) => {
      const route = META_ROUTES[String(req.url).split('/').pop() ?? ''];
      res.writeHead(route?.status ?? 404, { 'Content-Type': route?.contentType ?? 'text/plain' });
      res.end(route?.body ?? 'not found');
    }
  });
  metaBase = metaServer.baseUrl;
  const httpAdapter: AxiosAdapter = axios.getAdapter('http');
  axios.defaults.adapter = (config) => {
    lastGraphTimeout = config.timeout;
    return httpAdapter({ ...config, url: String(config.url).replace(GRAPH_ORIGIN, metaBase) });
  };

  appServer = await startHttpTestServer({ handler: buildErrorApp() });
  appBase = appServer.baseUrl;
});

afterAll(async () => {
  if (originalAdapter === undefined) delete axios.defaults.adapter;
  else axios.defaults.adapter = originalAdapter;
  await stopHttpTestServer(metaServer);
  await stopHttpTestServer(appServer);
  fs.rmSync(path.dirname(privateMediaPath), { recursive: true, force: true });
});

beforeEach(() => {
  stderrLines = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stderrLines.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Lo escrito a stderr no lleva token, headers, config ni teléfono completo; devuelve la línea parseada. */
function expectSafeErrorLine(module: string): ParsedLogLine {
  const output = stderrLines.join('');
  expect(output).not.toContain(SECRET_TOKEN);
  expect(output).not.toContain(FULL_PHONE);
  expect(output).not.toMatch(/"(config|headers|request)"/);
  expect(stderrLines).toHaveLength(1);
  const line = parseLine(stderrLines[0]);
  expect(line).toMatchObject({ level: 'error', module });
  expect(line.error).toEqual(expect.objectContaining({ name: expect.any(String), message: expect.any(String) }));
  return line;
}

describe('getMediaUrl (test 4)', () => {
  it('Meta responde 401 → null y el log a stderr no contiene el token', async () => {
    expect(await getMediaUrl({ mediaId: 'media-401' })).toBeNull();
    const line = expectSafeErrorLine('media');
    expect(line.error).toEqual(expect.objectContaining({ status: 401 }));
  });

  it.each(['media-nourl', 'media-url-number', 'media-text'])('respuesta sin `url` string (%s) → null', async (mediaId) => {
    expect(await getMediaUrl({ mediaId: mediaId })).toBeNull();
  });

  it('respuesta con `url` string y sin peso → esa url y fileSize null (control positivo)', async () => {
    expect(await getMediaUrl({ mediaId: 'media-ok' })).toStrictEqual({ url: 'https://lookaside.example/file', fileSize: null });
  });

  it('spec-48: con `file_size` numérico → el peso en bytes; con otro tipo → null (se descarga con el corte por flujo)', async () => {
    expect(await getMediaUrl({ mediaId: 'media-size' })).toStrictEqual({ url: 'https://lookaside.example/file', fileSize: 2048 });
    expect(await getMediaUrl({ mediaId: 'media-size-text' })).toStrictEqual({ url: 'https://lookaside.example/file', fileSize: null });
  });

  it('spec-48: la consulta a Graph sale con 15 s de tiempo máximo', async () => {
    await getMediaUrl({ mediaId: 'media-ok' });
    expect(lastGraphTimeout).toBe(15_000);
  });
});

describe('downloadMedia (test 4)', () => {
  it('Meta responde 500 → FAILED, no escribe archivo y el log a stderr no contiene el token', async () => {
    const filename = `${FULL_PHONE}-1700000000000-1.jpeg`;
    // F6b: el "Meta" local se permite de forma EXPLÍCITA para que la petición salga y Meta responda 500.
    expect(await downloadMedia({ mediaUrl: `${metaBase}/download-500`, filename: filename, allowedOrigins: [metaBase] })).toStrictEqual({ status: 'FAILED' });
    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expectSafeErrorLine('media');
  });
});

describe('errorHandler (test 5)', () => {
  it(`500 en /api/media/${FULL_PHONE}-x.jpg → respuesta genérica; log sin token ni teléfono completo`, async () => {
    const res = await fetch(`${appBase}/api/media/${FULL_PHONE}-x.jpg`);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ message: 'Error interno del servidor' });
    const line = expectSafeErrorLine('api');
    expect(line.method).toBe('GET');
    expect(String(line.path)).toMatch(/^\/api\/media\/.*5678-x\.jpg$/);
    expect(line.error).toEqual(expect.objectContaining({ status: 401 }));
  });

  it('un DomainError sale igual que antes: su status + { message, code } y no se loguea', async () => {
    const res = await fetch(`${appBase}/api/domain/${FULL_PHONE}-x.jpg`);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
    expect(stderrLines).toHaveLength(0);
  });
});
