// Tests de downloadMedia con allowlist, escritura segura y redirects (spec-00 F6b Tests 2–4, F6b2). Regla: la descarga lleva el
// token de WhatsApp, así que solo sale a un origen de la allowlist; fuera de ella no hay petición, no se escribe
// nada y se loguea solo el host. Un fallo al escribir → null, sin archivo parcial y log sin token (R23).
// downloadMedia, logger e isAllowedMediaUrl son reales; "Meta" es un HTTP local real que cuenta las peticiones.
// Solo se captura process.stderr.write (el sumidero del logger) y privateMediaPath → tmp dir.
import fs from 'fs';
import http from 'http';
import path from 'path';
import type { Server } from 'http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/** Token ficticio de WhatsApp: no debe salir hacia un host ajeno ni aparecer en un log. */
const SECRET_TOKEN = vi.hoisted(() => {
  const token = 'EAAG-whatsapp-test-token-F6B-must-not-leak';
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = token;
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/media-download-test';
  process.env.JWT_SECRET = 'test-jwt-secret-media-download';
  return token;
});

// Nunca cargar el .env real (CLAUDE.md §14).
vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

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

/** Bytes que entrega "Meta" (JPEG ficticio). */
const MEDIA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

/** Nombre con la forma que arma el webhook (datos ficticios). */
function mediaFilename(suffix: string): string {
  return `5210000000000-1700000000000-${suffix}.jpeg`;
}

type ParsedLine = Record<string, unknown>;

let metaServer: Server;
let metaOrigin = '';
let requestCount = 0;
/** Servidor B: NO está en la allowlist; destino de un redirect de A (F6b2). */
let outsideServer: Server;
let outsideOrigin = '';
let outsideRequestCount = 0;
let stderrLines: string[] = [];

/** Narrowing real del resultado de `JSON.parse`: solo un objeto plano es una línea de log. */
function isRecord(value: unknown): value is ParsedLine {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function onlyStderrLine(): ParsedLine {
  expect(stderrLines).toHaveLength(1);
  const parsed: unknown = JSON.parse(stderrLines[0]);
  if (!isRecord(parsed)) throw new Error('La línea de log no es un objeto JSON');
  return parsed;
}

beforeAll(async () => {
  outsideServer = http.createServer((_req, res) => {
    outsideRequestCount += 1;
    res.writeHead(200, { 'Content-Type': 'image/jpeg' });
    res.end(MEDIA_BYTES);
  });
  await new Promise<void>((resolve) => outsideServer.listen(0, '127.0.0.1', () => resolve()));
  const outsideAddress = outsideServer.address();
  if (outsideAddress === null || typeof outsideAddress === 'string') throw new Error('El server B no expuso un puerto TCP');
  outsideOrigin = `http://127.0.0.1:${outsideAddress.port}`;

  metaServer = http.createServer((req, res) => {
    requestCount += 1;
    if (String(req.url).startsWith('/redirect-outside')) {
      // A (permitido) manda a B (otro puerto, fuera de la allowlist); la URL de B lleva ruta y token sensibles.
      res.writeHead(302, { Location: `${outsideOrigin}/secret-path?access_token=${SECRET_TOKEN}` });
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
  });
  await new Promise<void>((resolve) => metaServer.listen(0, '127.0.0.1', () => resolve()));
  const address = metaServer.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  metaOrigin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => metaServer.close(() => resolve()));
  await new Promise<void>((resolve) => outsideServer.close(() => resolve()));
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
  it('con el default (solo Meta), una URL local → null, sin petición, sin archivo; warn con el host y sin la URL', async () => {
    const filename = mediaFilename('rejected-default');
    const url = `${metaOrigin}/media/secret-path?access_token=${SECRET_TOKEN}`;

    expect(await downloadMedia(url, filename)).toBeNull();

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

    expect(await downloadMedia(`${metaOrigin}/media`, mediaFilename('rejected-port'), [otherOrigin])).toBeNull();
    expect(requestCount).toBe(0);
  });

  it.each(['http://169.254.169.254/latest/meta-data/', 'no-es-una-url'])('%s con el default → null sin intentar descargar', async (url) => {
    expect(await downloadMedia(url, mediaFilename('rejected-other'))).toBeNull();
    expect(onlyStderrLine().level).toBe('warn');
  });
});

describe('downloadMedia · origen permitido (test 3)', () => {
  it('origen local explícito → una petición, escribe los bytes en privateMediaPath y devuelve /uploads/<archivo>', async () => {
    const filename = mediaFilename('allowed');

    expect(await downloadMedia(`${metaOrigin}/media`, filename, [metaOrigin])).toBe(`/uploads/${filename}`);

    expect(requestCount).toBe(1);
    expect(fs.readFileSync(path.join(privateMediaPath, filename)).equals(MEDIA_BYTES)).toBe(true);
    expect(stderrLines).toHaveLength(0);
  });
});

describe('downloadMedia · fallo de escritura (test 4, R23)', () => {
  it('directorio destino no escribible → null, sin archivo y log error sin token', async () => {
    const filename = mediaFilename('readonly-dir');
    fs.mkdirSync(privateMediaPath, { recursive: true });
    fs.chmodSync(privateMediaPath, 0o500);
    try {
      expect(await downloadMedia(`${metaOrigin}/media`, filename, [metaOrigin])).toBeNull();
    } finally {
      fs.chmodSync(privateMediaPath, 0o700);
    }

    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expect(onlyStderrLine().level).toBe('error');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });

  it('Meta corta la conexión a media descarga → null, NO queda archivo parcial y log error sin token', async () => {
    const filename = mediaFilename('truncated');

    expect(await downloadMedia(`${metaOrigin}/truncated`, filename, [metaOrigin])).toBeNull();

    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
    expect(onlyStderrLine().level).toBe('error');
    expect(stderrLines[0]).not.toContain(SECRET_TOKEN);
  });
});

describe('downloadMedia · redirects (spec-00 F6b2)', () => {
  it('A (permitido) → 302 a B (fuera de la allowlist) → null, B recibe 0 peticiones, sin archivo; un warn con el host de B sin URL', async () => {
    const filename = mediaFilename('redirect-outside');

    expect(await downloadMedia(`${metaOrigin}/redirect-outside`, filename, [metaOrigin])).toBeNull();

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
    const filename = mediaFilename('redirect-same');

    expect(await downloadMedia(`${metaOrigin}/redirect-same`, filename, [metaOrigin])).toBe(`/uploads/${filename}`);

    expect(requestCount).toBe(2);
    expect(fs.readFileSync(path.join(privateMediaPath, filename)).equals(MEDIA_BYTES)).toBe(true);
    expect(stderrLines).toHaveLength(0);
  });
});
