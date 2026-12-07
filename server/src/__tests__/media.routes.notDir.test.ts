// GET /api/media/:filename cuando una parte de la ruta física no es carpeta (ENOTDIR): igual que "ya no existe en
// disco", sale 404 { message: "Archivo no encontrado", code: "MEDIA_NOT_FOUND" } y no 500 (spec-12 ronda 4: el
// controller usa utils/fsErrors, que acepta ENOENT y ENOTDIR; mismo comportamiento que antes de la ronda).
// La raíz legada (`uploadsPath`) es un ARCHIVO, así que buscar ahí da ENOTDIR. Archivo separado de
// media.routes.test.ts porque las rutas de disco se fijan una vez por archivo.
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const TEST_JWT_SECRET = vi.hoisted(() => {
  const secret = 'test-jwt-secret-media-notdir';
  process.env.JWT_SECRET = secret;
  return secret;
});

vi.mock('../config/paths.js', async () => {
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-notdir-test-'));
  const legacyAsFile = nodePath.join(fixtureRoot, 'uploads');
  const privateDir = nodePath.join(fixtureRoot, 'private-media');
  nodeFs.writeFileSync(legacyAsFile, 'no-es-carpeta');
  nodeFs.mkdirSync(privateDir);
  return { uploadsPath: legacyAsFile, privateMediaPath: privateDir };
});

vi.mock('../services/mediaAccess.service.js', () => ({ findRegisteredMedia: vi.fn() }));

import fs from 'fs';
import path from 'path';
import { uploadsPath } from '../config/paths.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { mediaRouter } from '../routes/api/media.routes.js';
import { findRegisteredMedia } from '../services/mediaAccess.service.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';

let testServer: HttpTestServer;

beforeAll(async () => {
  const app = express();
  app.use('/api', mediaRouter);
  app.use(errorHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
  fs.rmSync(path.dirname(uploadsPath), { recursive: true, force: true });
});

describe('GET /api/media/:filename — la ruta física no es carpeta (ENOTDIR)', () => {
  it('archivo registrado que se busca bajo un archivo → 404 "Archivo no encontrado" en JSON, no 500', async () => {
    vi.mocked(findRegisteredMedia).mockResolvedValue({ mimeType: 'image/jpeg' });
    const token = jwt.sign({ sub: 'panel-tester' }, TEST_JWT_SECRET, { expiresIn: '5m' });

    const res = await fetch(`${testServer.baseUrl}/api/media/5210000000000-1700000000000-4444444444.jpeg`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toStrictEqual({ message: 'Archivo no encontrado', code: 'MEDIA_NOT_FOUND' });
  });
});
