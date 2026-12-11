// Tests de downloadMedia con allowlist, escritura segura y redirects (spec-00 F6b Tests 2–4, F6b2; tope de 5 redirects
// fijado en spec-09 con su valor literal). Regla: la descarga lleva el
// token de WhatsApp, así que solo sale a un origen de la allowlist; fuera de ella no hay petición, no se escribe
// nada y se loguea solo el host. Un fallo al escribir → FAILED, sin archivo parcial y log sin token (R23). spec-48: el
// resultado pasa a `{ status: DOWNLOADED, mediaUrl, bytes } | { status: FAILED }` (los bytes son el peso guardado).
// downloadMedia, logger e isAllowedMediaUrl son reales; "Meta" es un HTTP local real que cuenta las peticiones.
// Solo se captura process.stderr.write (el sumidero del logger) y privateMediaPath → tmp dir.
import fs from 'fs';
import path from 'path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno de prueba y dotenv neutralizado: setup/app.setup.ts (proyecto vitest "app", spec-03c).
/**
 * Token ficticio de WhatsApp: no debe salir hacia un host ajeno ni aparecer en un log. Sobreescribe el
 * WHATSAPP_TOKEN común del setup porque el esperado busca ESTA marca (antes de importar config/env).
 */
const SECRET_TOKEN = vi.hoisted(() => {
  const token = 'EAAG-whatsapp-test-token-F6B-must-not-leak';
  process.env.WHATSAPP_TOKEN = token;
  return token;
});

vi.mock('../config/paths.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config/paths.js')>();
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-download-test-'));
  return { ...original, privateMediaPath: nodePath.join(fixtureRoot, 'private-media') };
});

import { privateMediaPath } from '../config/paths.js';
import { downloadMedia } from '../services/media.service.js';
import type { JsonBody } from './helpers/broadcastTest.types.js';
import type { DownloadedFileInput, MediaFilenameSuffixInput } from './helpers/appTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import { parseJson } from './helpers/json.js';

/** Ruta de "Meta" que encadena redirects: /chain/<cuántos faltan>. */
const CHAIN_PATH = '/chain/';

/** Bytes que entrega "Meta" (JPEG ficticio). */
const MEDIA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

/** Descarga fallida (spec-48: antes `null`). */
const FAILED = { status: 'FAILED' };

/** Descarga completa (spec-48: antes la llave sola): la llave lógica y los 10 bytes de MEDIA_BYTES. */
function downloaded(input: DownloadedFileInput) {
  return { status: 'DOWNLOADED', mediaUrl: `/uploads/${input.filename}`, bytes: 10 };
}

/** Nombre con la forma que arma el webhook (datos ficticios). */
function mediaFilename(input: MediaFilenameSuffixInput): string {
  return `5210000000000-1700000000000-${input.suffix}.jpeg`;
}

let metaServer: HttpTestServer;
let metaOrigin = '';
let requestCount = 0;
/** Servidor B: NO está en la allowlist; destino de un redirect de A (F6b2). */
let outsideServer: HttpTestServer;
let outsideOrigin = '';
let outsideRequestCount = 0;
let stderrLines: string[] = [];

/** La única línea que escribió el logger en stderr, ya parseada (falla el test si hay otra cantidad). */
function onlyStderrLine(): JsonBody {
  expect(stderrLines).toHaveLength(1);
  return parseJson(stderrLines[0] ?? '');
}

beforeAll(async () => {
  outsideServer = await startHttpTestServer({
    handler: (_req, res) => {
      outsideRequestCount += 1;
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      res.end(MEDIA_BYTES);
    }
  });
  outsideOrigin = outsideServer.baseUrl;

  metaServer = await startHttpTestServer({ handler: (req, res) => {
    requestCount += 1;
    if (String(req.url).startsWith('/redirect-outside')) {
      // A (permitido) manda a B (otro puerto, fuera de la allowlist); la URL de B lleva ruta y token sensibles.
      res.writeHead(302, { Location: `${outsideOrigin}/secret-path?access_token=${SECRET_TOKEN}` });
      res.end();
      return;
    }
    if (String(req.url).startsWith(CHAIN_PATH)) {
      // Cadena de redirects dentro del MISMO origen: /chain/N → /chain/N-1 → … → /chain/0 entrega la imagen.
      const remaining = Number(String(req.url).slice(CHAIN_PATH.length));
      if (remaining === 0) {
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        res.end(MEDIA_BYTES);
        return;
      }
      res.writeHead(302, { Location: `${metaOrigin}/chain/${remaining - 1}` });
      res.end();
      return;
    }
    if (String(req.url).startsWith('/redirect-same')) {
      res.writeHead(302, { Location: `${metaOrigin}/media` });
      res.end();
      return;
    }
    if (String(req.url).startsWith('/truncated')) {
      // Promete 1000 bytes, manda 4 y corta la conexión: el stream falla a media escritura.
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': '1000' });
      res.write(MEDIA_BYTES.subarray(0, 4), () => res.socket?.destroy());
      return;
    }
    res.writeHead(200, { 'Content-Type': 'image/jpeg' });
    res.end(MEDIA_BYTES);
  } });
  metaOrigin = metaServer.baseUrl;
});

afterAll(async () => {
  await stopHttpTestServer(metaServer);
  await stopHttpTestServer(outsideServer);
  fs.rmSync(path.dirname(privateMediaPath), { recursive: true, force: true });
});

beforeEach(() => {
  requestCount = 0;
  outsideRequestCount = 0;
  stderrLines = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stderrLines.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('downloadMedia · origen fuera de la allowlist (test 2)', () => {
  it('con el default (solo Meta), una URL local → FAILED, sin petición, sin archivo; warn con el host y sin la URL', async () => {
    const filename = mediaFilename({ suffix: 'rejected-default' });
    const url = `${metaOrigin}/media/secret-path?access_token=${SECRET_TOKEN}`;

    expect(await downloadMedia({ mediaUrl: url, filename: filename })).toStrictEqual(FAILED);

    expect(requestCount).toBe(0);
    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    const line = onlyStderrLine();
    expect(line.level).toBe('warn');
    expect(line.host).toBe(new URL(metaOrigin).host);
    expect(stderrLines[0]).not.toContain('secret-path');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });

  it('allowlist explícita con OTRO puerto del mismo host → rechazada, sin petición', async () => {
    const otherOrigin = `http://127.0.0.1:${Number(new URL(metaOrigin).port) + 1}`;

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/media`, filename: mediaFilename({ suffix: 'rejected-port' }), allowedOrigins: [otherOrigin] })).toStrictEqual(FAILED);
    expect(requestCount).toBe(0);
  });

  it.each(['http://169.254.169.254/latest/meta-data/', 'no-es-una-url'])('%s con el default → FAILED sin intentar descargar', async (url) => {
    expect(await downloadMedia({ mediaUrl: url, filename: mediaFilename({ suffix: 'rejected-other' }) })).toStrictEqual(FAILED);
    expect(onlyStderrLine().level).toBe('warn');
  });
});

describe('downloadMedia · origen permitido (test 3)', () => {
  it('origen local explícito → una petición, escribe los bytes en privateMediaPath y devuelve /uploads/<archivo>', async () => {
    const filename = mediaFilename({ suffix: 'allowed' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/media`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(downloaded({ filename }));

    expect(requestCount).toBe(1);
    expect(fs.readFileSync(path.join(privateMediaPath, filename)).equals(MEDIA_BYTES)).toBe(true);
    expect(stderrLines).toHaveLength(0);
  });
});

describe('downloadMedia · fallo de escritura (test 4, R23)', () => {
  it('directorio destino no escribible → FAILED, sin archivo y log error sin token', async () => {
    const filename = mediaFilename({ suffix: 'readonly-dir' });
    fs.mkdirSync(privateMediaPath, { recursive: true });
    fs.chmodSync(privateMediaPath, 0o500);
    try {
      expect(await downloadMedia({ mediaUrl: `${metaOrigin}/media`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(FAILED);
    } finally {
      fs.chmodSync(privateMediaPath, 0o700);
    }

    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expect(onlyStderrLine().level).toBe('error');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });

  it('Meta corta la conexión a media descarga → FAILED, NO queda archivo parcial y log error sin token', async () => {
    const filename = mediaFilename({ suffix: 'truncated' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/truncated`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(FAILED);

    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expect(onlyStderrLine().level).toBe('error');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });
});

describe('downloadMedia · redirects (spec-00 F6b2)', () => {
  it('A (permitido) → 302 a B (fuera de la allowlist) → FAILED, B recibe 0 peticiones, sin archivo; un warn con el host de B sin URL', async () => {
    const filename = mediaFilename({ suffix: 'redirect-outside' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/redirect-outside`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(FAILED);

    expect(requestCount).toBe(1);
    expect(outsideRequestCount).toBe(0);
    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    const line = onlyStderrLine();
    expect(line.level).toBe('warn');
    expect(line.host).toBe(new URL(outsideOrigin).host);
    expect(stderrLines[0]).not.toContain('secret-path');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });

  it('A → 302 a otra ruta del MISMO origen A → descarga OK y devuelve /uploads/<archivo>', async () => {
    const filename = mediaFilename({ suffix: 'redirect-same' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/redirect-same`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(downloaded({ filename }));

    expect(requestCount).toBe(2);
    expect(fs.readFileSync(path.join(privateMediaPath, filename)).equals(MEDIA_BYTES)).toBe(true);
    expect(stderrLines).toHaveLength(0);
  });

  // spec-09: tope de redirects con su valor literal de hoy (5), dentro de un origen permitido.
  it('5 redirects seguidos dentro del origen permitido → descarga OK (6 peticiones)', async () => {
    const filename = mediaFilename({ suffix: 'chain-5' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/chain/5`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(downloaded({ filename }));

    expect(requestCount).toBe(6);
    expect(fs.readFileSync(path.join(privateMediaPath, filename)).equals(MEDIA_BYTES)).toBe(true);
  });

  it('6 redirects → FAILED, sin archivo y el log sin token', async () => {
    const filename = mediaFilename({ suffix: 'chain-6' });

    expect(await downloadMedia({ mediaUrl: `${metaOrigin}/chain/6`, filename: filename, allowedOrigins: [metaOrigin] })).toStrictEqual(FAILED);

    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expect(stderrLines.join('\n')).not.toContain(SECRET_TOKEN);
  });
});
