// Tests de downloadMedia (spec-00-F1 T4): la media nueva de cliente se escribe en privateMediaPath (fuera de
// `public/`) y se devuelve la llave lógica `/uploads/<archivo>`. Sin mocks de axios ni de la pieza: la
// "Graph API de Meta" es un servidor HTTP local real que sirve bytes; los directorios son tmp dirs reales.
// spec-48 (M6): con `maxBytes` la descarga se corta en cuanto se pasa (OVER_QUOTA, sin archivo a medias; justo el tope
// sí entra) y toda la descarga tiene un tiempo máximo de 60 s (una conexión colgada → FAILED, sin archivo).
import fs from 'fs';
import path from 'path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

// Entorno de prueba y dotenv neutralizado: setup/app.setup.ts (proyecto vitest "app", spec-03c).

// El privado NO se crea aquí: downloadMedia debe crearlo si falta (spec T4, tabla de archivos).
vi.mock('../config/paths.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config/paths.js')>();
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-service-test-'));
  return {
    ...original,
    uploadsPath: nodePath.join(fixtureRoot, 'public/uploads'),
    privateMediaPath: nodePath.join(fixtureRoot, 'storage/private-media')
  };
});

import { privateMediaPath, uploadsPath } from '../config/paths.js';
import { downloadMedia } from '../services/media.service.js';

/** Bytes que "Meta" entrega para el archivo (JPEG ficticio). */
const MEDIA_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

/** Nombre con la forma que arma el webhook (`<waId>-<timestamp>-<id>.<ext>`, datos ficticios). */
const FILENAME = '5210000000000-1700000000000-1234567890.jpeg';

let metaServer: HttpTestServer;
let mediaUrl = '';
/** Resultado de la única descarga del archivo; cada caso lo inspecciona sin depender de otro caso (R11). */
let downloadResult: unknown = null;

beforeAll(async () => {
  metaServer = await startHttpTestServer({
    handler: (req, res) => {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      // Conexión colgada: manda la cabecera y nunca el cuerpo.
      if (String(req.url).endsWith('/colgada')) return;
      res.end(MEDIA_BYTES);
    }
  });
  mediaUrl = `${metaServer.baseUrl}/media/ficticia`;
  // F6b: el "Meta" local se permite de forma EXPLÍCITA (el default solo acepta https://lookaside.fbsbx.com).
  downloadResult = await downloadMedia({ mediaUrl: mediaUrl, filename: FILENAME, allowedOrigins: [new URL(mediaUrl).origin] });
});

afterAll(async () => {
  await stopHttpTestServer(metaServer);
  fs.rmSync(path.dirname(path.dirname(privateMediaPath)), { recursive: true, force: true });
});

describe('downloadMedia — destino privado (spec-00-F1 T4)', () => {
  it('devuelve la llave lógica /uploads/<archivo>, no la ruta física', () => {
    expect(downloadResult).toStrictEqual({ status: 'DOWNLOADED', mediaUrl: `/uploads/${FILENAME}`, bytes: 10 });
  });

  it('escribe el archivo con los bytes de Meta en privateMediaPath (creando el directorio si faltaba)', () => {
    const written = fs.readFileSync(path.join(privateMediaPath, FILENAME));
    expect(written.equals(MEDIA_BYTES)).toBe(true);
  });

  it('no escribe nada bajo public/uploads (criterio 1: ninguna media nueva de cliente bajo public/)', () => {
    expect(fs.existsSync(path.join(uploadsPath, FILENAME))).toBe(false);
  });
});

describe('downloadMedia — tope de bytes y tiempo máximo (spec-48 M6)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('justo el tope (los 10 bytes con maxBytes 10) → se guarda', async () => {
    const filename = '5210000000000-1700000000000-tope-justo.jpeg';
    const origin = new URL(mediaUrl).origin;
    expect(await downloadMedia({ mediaUrl, filename, allowedOrigins: [origin], maxBytes: 10 })).toStrictEqual({ status: 'DOWNLOADED', mediaUrl: `/uploads/${filename}`, bytes: 10 });
  });

  it('se pasa del tope a media descarga (maxBytes 9) → OVER_QUOTA y no queda archivo a medias', async () => {
    const filename = '5210000000000-1700000000000-tope-pasado.jpeg';
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    expect(await downloadMedia({ mediaUrl, filename, allowedOrigins: [new URL(mediaUrl).origin], maxBytes: 9 })).toStrictEqual({ status: 'OVER_QUOTA' });
    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
  });

  it('conexión colgada → la descarga sale con 60 s de tiempo máximo y, al vencer, FAILED sin archivo', async () => {
    const filename = '5210000000000-1700000000000-colgada.jpeg';
    const realTimeout = AbortSignal.timeout.bind(AbortSignal);
    // El tiempo que pide la descarga se registra y se acorta a 50 ms para no esperar el minuto real.
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(50));
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const hanging = `${new URL(mediaUrl).origin}/media/colgada`;
    expect(await downloadMedia({ mediaUrl: hanging, filename, allowedOrigins: [new URL(mediaUrl).origin] })).toStrictEqual({ status: 'FAILED' });
    expect(timeoutSpy.mock.calls).toStrictEqual([[60_000]]);
    expect(fs.existsSync(path.join(privateMediaPath, filename))).toBe(false);
  });
});
