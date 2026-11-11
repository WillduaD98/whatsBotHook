// Tests del estático de /uploads en createApp() (spec-00-F1 T3) de punta a punta por HTTP:
// createApp real + express.static real + fallback de la SPA real, sobre un puerto efímero.
// Solo se aísla la frontera del disco: `uploadsPath` y `repoRoot` (config/paths) → tmp dir con archivos reales.
// Regla de negocio (criterios 1, 2 y 4 del spec): la raíz de uploads (media de clientes) NUNCA se sirve sin
// token; las subcarpetas de marketing sí; ningún traversal alcanza la raíz.
import fs from 'fs';
import http from 'http';
import path from 'path';
import type { Server } from 'http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse. Valores de prueba ANTES de cualquier import y dotenv
// neutralizado para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/app-uploads-test';
  process.env.JWT_SECRET = 'test-jwt-secret-app-uploads';
  // auth.service arma la lista de usuarios al importarse (vía webhookRouter). Este test no hace login:
  // basta un usuario con hash de formato bcrypt ficticio para que el módulo cargue.
  process.env.AUTH_USERNAME = 'uploads-tester';
  process.env.AUTH_PASSWORD_HASH = `$2b$10$${'a'.repeat(53)}`;
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

vi.mock('../config/paths.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config/paths.js')>();
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'app-uploads-test-'));
  return {
    ...original,
    repoRoot: fixtureRoot,
    uploadsPath: nodePath.join(fixtureRoot, 'uploads'),
    privateMediaPath: nodePath.join(fixtureRoot, 'storage/private-media')
  };
});

import { privateMediaPath, repoRoot, uploadsPath } from '../config/paths.js';
import { createApp } from '../app.js';

/** Subcarpetas que el spec declara públicas (marketing). Se listan aquí desde el spec, no desde app.ts. */
const MARKETING_SUBDIRS = ['broadcast', 'template', 'weekly-tip', 'piloto'];

/** Archivo de cliente en la raíz de uploads, con la forma que genera downloadMedia (datos ficticios). */
const ROOT_FILENAME = '5210000000000-1700000000000-1234567890.jpeg';
const ROOT_MARKER = 'ROOT-CLIENT-MEDIA-MUST-NOT-LEAK';

/** Media nueva de cliente (T4): vive solo en privateMediaPath, fuera de `public/`. */
const PRIVATE_FILENAME = '5210000000000-1700000000001-2222222222.jpeg';
const PRIVATE_MARKER = 'PRIVATE-CLIENT-MEDIA-MUST-NOT-LEAK';

/** index.html falso de la SPA: si aparece en una respuesta de /uploads, el fallback se coló. */
const SPA_MARKER = 'SPA-INDEX-HTML-MUST-NOT-ANSWER-UPLOADS';

/** Nombre del archivo de marketing que se coloca en cada subcarpeta pública. */
const MARKETING_FILENAME = 'banner.txt';

/** Subcarpeta fuera de la allowlist, con archivo real en disco, para probar que no se sirve. */
const UNLISTED_SUBDIR = 'otra';

type RawResponse = { status: number; body: string };

let server: Server;
let port = 0;

/**
 * GET por `http.request` mandando `rawPath` tal cual. `fetch` normaliza `../` antes de enviar; aquí no,
 * para que el traversal llegue realmente al servidor.
 */
function rawGet(rawPath: string, accept = '*/*'): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET', headers: { accept } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
    });
    request.on('error', reject);
    request.end();
  });
}

/** Espera que la respuesta no exponga la media de cliente ni el HTML de la SPA. */
function expectNothingLeaked(response: RawResponse): void {
  expect(response.body).not.toContain(ROOT_MARKER);
  expect(response.body).not.toContain(PRIVATE_MARKER);
  expect(response.body).not.toContain(SPA_MARKER);
}

/** Crea el árbol de fixtures: raíz con media de cliente, subcarpetas de marketing, una no listada y la SPA. */
function writeFixtures(): void {
  fs.mkdirSync(uploadsPath, { recursive: true });
  fs.writeFileSync(path.join(uploadsPath, ROOT_FILENAME), ROOT_MARKER);
  fs.mkdirSync(privateMediaPath, { recursive: true });
  fs.writeFileSync(path.join(privateMediaPath, PRIVATE_FILENAME), PRIVATE_MARKER);
  for (const subdir of [...MARKETING_SUBDIRS, UNLISTED_SUBDIR]) {
    fs.mkdirSync(path.join(uploadsPath, subdir), { recursive: true });
    fs.writeFileSync(path.join(uploadsPath, subdir, MARKETING_FILENAME), `MARKETING-${subdir}`);
  }
  const clientDist = path.join(repoRoot, 'client/dist');
  fs.mkdirSync(clientDist, { recursive: true });
  fs.writeFileSync(path.join(clientDist, 'index.html'), `<html>${SPA_MARKER}</html>`);
}

beforeAll(async () => {
  writeFixtures();
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  port = address.port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(repoRoot, { recursive: true, force: true });
});

describe('createApp · raíz de /uploads (media de clientes) cerrada', () => {
  it('GET /uploads/<archivo-raíz> → 404 sin servir el contenido', async () => {
    const response = await rawGet(`/uploads/${ROOT_FILENAME}`);
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });

  it('GET /uploads/<archivo-raíz> con Accept text/html → 404, no cae al index.html de la SPA', async () => {
    const response = await rawGet(`/uploads/${ROOT_FILENAME}`, 'text/html');
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });

  it('GET /uploads/<archivo-del-privado> sin token → 404: ningún estático alcanza privateMediaPath (T4)', async () => {
    const response = await rawGet(`/uploads/${PRIVATE_FILENAME}`, 'text/html');
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });

  it('GET /uploads/<subcarpeta-marketing>/../../storage/private-media/<archivo> → 404 (T4)', async () => {
    const response = await rawGet(`/uploads/broadcast/../../storage/private-media/${PRIVATE_FILENAME}`);
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });

  it('GET /uploads/ → 404 (sin listado ni index)', async () => {
    const response = await rawGet('/uploads/', 'text/html');
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });

  it('subcarpeta fuera de la allowlist → 404 aunque el archivo exista en disco', async () => {
    const response = await rawGet(`/uploads/${UNLISTED_SUBDIR}/${MARKETING_FILENAME}`);
    expect(response.status).toBe(404);
    expect(response.body).not.toContain(`MARKETING-${UNLISTED_SUBDIR}`);
  });
});

describe('createApp · subcarpetas de marketing públicas', () => {
  it.each(MARKETING_SUBDIRS)('GET /uploads/%s/<x> → 200 con el contenido sin token', async (subdir) => {
    const response = await rawGet(`/uploads/${subdir}/${MARKETING_FILENAME}`);
    expect(response.status).toBe(200);
    expect(response.body).toBe(`MARKETING-${subdir}`);
  });
});

describe('createApp · traversal desde marketing hacia la raíz', () => {
  it.each([
    `/uploads/broadcast/../${ROOT_FILENAME}`,
    `/uploads/template/%2e%2e/${ROOT_FILENAME}`,
    `/uploads/weekly-tip/%2E%2E/${ROOT_FILENAME}`,
    `/uploads/piloto/..%2f${ROOT_FILENAME}`,
    `/uploads/broadcast/%2e%2e%2f${ROOT_FILENAME}`
  ])('%s → 404 sin servir el archivo de la raíz', async (rawPath) => {
    const response = await rawGet(rawPath);
    expect(response.status).toBe(404);
    expectNothingLeaked(response);
  });
});
