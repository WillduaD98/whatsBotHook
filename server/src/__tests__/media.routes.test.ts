// Tests del endpoint GET /api/media/:filename (spec-00-F1 T1) de punta a punta por HTTP:
// requireAuth real + controller real + mapper real + errorHandler real, sobre un express() en puerto efímero.
// Solo se aíslan las fronteras: el directorio de uploads (→ tmp dir) y la consulta a BD de pertenencia
// (findRegisteredMedia, colaborador; no es la pieza bajo prueba). Sin dependencias nuevas: fetch nativo.
import fs from 'fs';
import path from 'path';
import type { Server } from 'http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse. Se ponen valores de prueba ANTES de cualquier import
// y se neutraliza dotenv para que el test jamás cargue el .env real (CLAUDE.md §14).
const TEST_JWT_SECRET = vi.hoisted(() => {
  const secret = 'test-jwt-secret-media-routes';
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/media-routes-test';
  process.env.JWT_SECRET = secret;
  return secret;
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

// Dos directorios reales hermanos bajo un tmp común: la raíz legada (`uploadsPath`, T1) y el privado (T4).
vi.mock('../config/paths.js', async () => {
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-routes-test-'));
  const legacyDir = nodePath.join(fixtureRoot, 'uploads');
  const privateDir = nodePath.join(fixtureRoot, 'private-media');
  nodeFs.mkdirSync(legacyDir);
  nodeFs.mkdirSync(privateDir);
  return { uploadsPath: legacyDir, privateMediaPath: privateDir };
});

vi.mock('../services/mediaAccess.service.js', () => ({ findRegisteredMedia: vi.fn() }));

import { privateMediaPath, uploadsPath } from '../config/paths.js';
import { findRegisteredMedia } from '../services/mediaAccess.service.js';
import { mediaRouter } from '../routes/api/media.routes.js';
import { errorHandler } from '../middleware/errorHandler.js';

const findRegisteredMediaMock = vi.mocked(findRegisteredMedia);

/** Archivo de cliente con la forma que genera downloadMedia (datos ficticios). */
const PROOF_FILENAME = '5210000000000-1700000000000-1234567890.jpeg';
const PROOF_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

/** Media nueva (T4): vive solo en el directorio privado. */
const PRIVATE_FILENAME = '5210000000000-1700000000001-2222222222.png';
const PRIVATE_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Mismo nombre en privado y legado con bytes distintos: para saber cuál de los dos se sirvió. */
const BOTH_FILENAME = '5210000000000-1700000000002-3333333333.jpeg';
const BOTH_PRIVATE_BYTES = Buffer.from('PRIVATE-COPY');
const BOTH_LEGACY_BYTES = Buffer.from('LEGACY-COPY');

let server: Server;
let baseUrl = '';

/** Token como lo emite el login del panel (`{ sub: username }`), firmado con el secreto de prueba. */
function signPanelToken(secret: string = TEST_JWT_SECRET): string {
  return jwt.sign({ sub: 'panel-tester' }, secret, { expiresIn: '5m' });
}

function getMedia(encodedFilename: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  return fetch(`${baseUrl}/api/media/${encodedFilename}`, { headers });
}

beforeAll(async () => {
  fs.writeFileSync(path.join(uploadsPath, PROOF_FILENAME), PROOF_BYTES);
  fs.writeFileSync(path.join(privateMediaPath, PRIVATE_FILENAME), PRIVATE_BYTES);
  fs.writeFileSync(path.join(privateMediaPath, BOTH_FILENAME), BOTH_PRIVATE_BYTES);
  fs.writeFileSync(path.join(uploadsPath, BOTH_FILENAME), BOTH_LEGACY_BYTES);

  const app = express();
  app.use('/api', mediaRouter);
  app.use(errorHandler);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(path.dirname(uploadsPath), { recursive: true, force: true });
});

beforeEach(() => {
  findRegisteredMediaMock.mockReset();
});

describe('GET /api/media/:filename — autenticación (deny-by-default, §23)', () => {
  it('sin header Authorization → 401 y no consulta la BD', async () => {
    const res = await getMedia(PROOF_FILENAME);
    expect(res.status).toBe(401);
    expect(findRegisteredMediaMock).not.toHaveBeenCalled();
  });

  it('esquema distinto de Bearer → 401', async () => {
    const res = await fetch(`${baseUrl}/api/media/${PROOF_FILENAME}`, {
      headers: { Authorization: `Basic ${signPanelToken()}` }
    });
    expect(res.status).toBe(401);
  });

  it('token firmado con otro secreto → 401', async () => {
    const res = await getMedia(PROOF_FILENAME, signPanelToken('otro-secreto-que-no-es-el-del-server'));
    expect(res.status).toBe(401);
    expect(findRegisteredMediaMock).not.toHaveBeenCalled();
  });

  it('token expirado → 401', async () => {
    const expired = jwt.sign({ sub: 'panel-tester', exp: Math.floor(Date.now() / 1000) - 60 }, TEST_JWT_SECRET);
    const res = await getMedia(PROOF_FILENAME, expired);
    expect(res.status).toBe(401);
  });
});

describe('GET /api/media/:filename — con sesión válida', () => {
  it('archivo registrado y presente → 200 con el binario y headers seguros', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia(PROOF_FILENAME, signPanelToken());

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('content-disposition')).toBe('inline');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(Buffer.from(await res.arrayBuffer()).equals(PROOF_BYTES)).toBe(true);
  });

  it('busca la pertenencia por el mediaUrl exacto con que la BD registra el archivo (D3.1)', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    await getMedia(PROOF_FILENAME, signPanelToken());

    expect(findRegisteredMediaMock).toHaveBeenCalledWith(`/uploads/${PROOF_FILENAME}`);
  });

  it('registrado con mimeType peligroso (text/html) → se fuerza descarga binaria, nunca inline', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'text/html' });

    const res = await getMedia(PROOF_FILENAME, signPanelToken());

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect(res.headers.get('content-disposition')).toBe('attachment');
  });

  it('archivo en disco pero no registrado en BD → 404 con mensaje seguro', async () => {
    findRegisteredMediaMock.mockResolvedValue(null);

    const res = await getMedia(PROOF_FILENAME, signPanelToken());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
  });

  it('registrado en BD pero ya no existe en disco → 404 (no 500)', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia('5210000000000-1700000000000-9999999999.jpeg', signPanelToken());

    expect(res.status).toBe(404);
    // El 404 es un error JSON: no puede heredar los headers de media que se pusieron antes de intentar el envío.
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
  });
});

describe('GET /api/media/:filename — path traversal', () => {
  // Cada caso llega al controller como UN segmento (el `/` va codificado), así que el 404 lo da la
  // validación del nombre, no el router de express: por eso se exige el body de MediaError.
  it.each([
    '..%2F..%2Fpackage.json',
    '%2e%2e%2F%2e%2e%2Fpackage.json',
    '..%5C..%5Cpackage.json',
    '%2Fetc%2Fpasswd',
    '.gitkeep'
  ])('"%s" → 404 MEDIA_NOT_FOUND sin consultar la BD', async (encodedFilename) => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia(encodedFilename, signPanelToken());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
    expect(findRegisteredMediaMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/media/:filename — directorio privado + legado (spec-00-F1 T4)', () => {
  it('archivo registrado que vive en privateMediaPath → 200 con su binario y el Content-Type guardado', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/png' });

    const res = await getMedia(PRIVATE_FILENAME, signPanelToken());

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await res.arrayBuffer()).equals(PRIVATE_BYTES)).toBe(true);
    // La llave lógica no cambia de formato aunque el archivo físico esté en el privado (D4).
    expect(findRegisteredMediaMock).toHaveBeenCalledWith(`/uploads/${PRIVATE_FILENAME}`);
  });

  it('archivo registrado que vive solo en la raíz legada (uploadsPath) → 200 (sigue funcionando hasta T5)', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia(PROOF_FILENAME, signPanelToken());

    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).equals(PROOF_BYTES)).toBe(true);
  });

  it('si el archivo existe en ambos, se sirve el del privado (se resuelve primero ahí)', async () => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia(BOTH_FILENAME, signPanelToken());

    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).equals(BOTH_PRIVATE_BYTES)).toBe(true);
  });

  it('archivo del privado sin token → 401', async () => {
    const res = await getMedia(PRIVATE_FILENAME);
    expect(res.status).toBe(401);
  });

  it('archivo del privado presente en disco pero no registrado → 404', async () => {
    findRegisteredMediaMock.mockResolvedValue(null);

    const res = await getMedia(PRIVATE_FILENAME, signPanelToken());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
  });

  // Traversal entre las dos ubicaciones (son hermanas en el fixture): desde una no se alcanza la otra.
  it.each([
    `..%2Fprivate-media%2F${PRIVATE_FILENAME}`,
    `%2e%2e%2Fprivate-media%2F${PRIVATE_FILENAME}`,
    `..%2Fuploads%2F${PROOF_FILENAME}`,
    `%2e%2e%2Fuploads%2F${PROOF_FILENAME}`
  ])('"%s" → 404 MEDIA_NOT_FOUND sin consultar la BD', async (encodedFilename) => {
    findRegisteredMediaMock.mockResolvedValue({ mimeType: 'image/jpeg' });

    const res = await getMedia(encodedFilename, signPanelToken());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
    expect(findRegisteredMediaMock).not.toHaveBeenCalled();
  });
});
