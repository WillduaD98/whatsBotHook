// Tests de downloadMedia (spec-00-F1 T4): la media nueva de cliente se escribe en privateMediaPath (fuera de
// `public/`) y se devuelve la llave lógica `/uploads/<archivo>`. Sin mocks de axios ni de la pieza: la
// "Graph API de Meta" es un servidor HTTP local real que sirve bytes; los directorios son tmp dirs reales.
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
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/media-service-test';
  process.env.JWT_SECRET = 'test-jwt-secret-media-service';
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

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

let metaServer: Server;
let mediaUrl = '';
/** Resultado de la única descarga del archivo; cada caso lo inspecciona sin depender de otro caso (R11). */
let downloadResult: string | null = null;

beforeAll(async () => {
  metaServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'image/jpeg' });
    res.end(MEDIA_BYTES);
  });
  await new Promise<void>((resolve) => {
    metaServer.listen(0, '127.0.0.1', () => resolve());
  });
  const address = metaServer.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  mediaUrl = `http://127.0.0.1:${address.port}/media/ficticia`;
  // F6b: el "Meta" local se permite de forma EXPLÍCITA (el default solo acepta https://lookaside.fbsbx.com).
  downloadResult = await downloadMedia(mediaUrl, FILENAME, [new URL(mediaUrl).origin]);
});

afterAll(async () => {
  await new Promise<void>((resolve) => metaServer.close(() => resolve()));
  fs.rmSync(path.dirname(path.dirname(privateMediaPath)), { recursive: true, force: true });
});

describe('downloadMedia — destino privado (spec-00-F1 T4)', () => {
  it('devuelve la llave lógica /uploads/<archivo>, no la ruta física', () => {
    expect(downloadResult).toBe(`/uploads/${FILENAME}`);
  });

  it('escribe el archivo con los bytes de Meta en privateMediaPath (creando el directorio si faltaba)', () => {
    const written = fs.readFileSync(path.join(privateMediaPath, FILENAME));
    expect(written.equals(MEDIA_BYTES)).toBe(true);
  });

  it('no escribe nada bajo public/uploads (criterio 1: ninguna media nueva de cliente bajo public/)', () => {
    expect(fs.existsSync(path.join(uploadsPath, FILENAME))).toBe(false);
  });
});
