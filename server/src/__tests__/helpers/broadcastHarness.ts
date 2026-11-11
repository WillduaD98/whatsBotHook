// Arnés HTTP compartido por los tests de POST /api/broadcast/send (spec-00-F1 T8a/T8c; partido en spec-01 0c R34).
// Se importa DESPUÉS de los `vi.mock` del archivo de test, así que lo que importa de la app (sendBroadcast,
// whatsapp.service, context.service) ya llega mockeado. Monta la cadena de producción (multer real de broadcast →
// sendBroadcast → errorHandler) más 2 rutas de apoyo, en un puerto efímero; cwd → tmp dir señuelo (T8c).
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';
import express from 'express';
import multer from 'multer';
import { afterAll, beforeAll, beforeEach, expect, vi } from 'vitest';
import { uploadsPath } from '../../config/paths.js';
import { sendBroadcast } from '../../controllers/broadcast.controller.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { broadcastUploadMiddleware } from '../../routes/api/uploads.js';
import { saveOutgoingMessage } from '../../services/context.service.js';
import { sendImage, sendText, uploadImageMedia } from '../../services/whatsapp.service.js';
import { fakeDb } from './broadcastMocks.js';
import type { HttpText, JsonBody, RecipientRow, SendEvent, TestImage } from './broadcastTest.types.js';
import { parseJson } from './json.js';

export { parseJson };

export const sendTextMock = vi.mocked(sendText);
export const sendImageMock = vi.mocked(sendImage);
export const uploadImageMediaMock = vi.mocked(uploadImageMedia);
export const saveOutgoingMessageMock = vi.mocked(saveOutgoingMessage);

/** Tope de imágenes y de tamaño del contrato (MAX_BROADCAST_IMAGES / MAX_BROADCAST_IMAGE_SIZE_BYTES). */
export const MAX_IMAGES = 10;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Tope de destinatarios y de `failures` del contrato. */
export const MAX_RECIPIENTS = 5000;
export const MAX_FAILURES_LISTED = 50;

/** Texto interno que una falla de Meta podría traer; jamás debe llegar al cliente. */
export const INTERNAL_DETAIL = 'INTERNAL-META-DETAIL-must-not-leak';

export const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Cadena de producción (multer real de broadcast → sendBroadcast → errorHandler), sin auth ni rate limit. */
export const ROUTE_PROD = '/prod/broadcast/send';
/** Multer permisivo (sin filtro ni límites de producción): alcanza las validaciones propias del controller. */
export const ROUTE_PERMISSIVE = '/permissive/broadcast/send';
/** Multer con diskStorage: entrega archivos SIN `buffer` (caso "buffer inválido"). */
export const ROUTE_DISK_STORAGE = '/disk-storage/broadcast/send';


/** Estado vivo del arnés; cada archivo de test lo lee después de `useBroadcastHarness()`. */
export const harness = {
  baseUrl: '',
  /** cwd señuelo: si alguien vuelve a escribir en process.cwd()/public/uploads/broadcast, aparece aquí. */
  decoyCwd: '',
  sendLog: new Array<SendEvent>()
};

export function png(name: string): TestImage {
  return { name, type: 'image/png', bytes: PNG_BYTES };
}

export function recipientsOf(...waIds: string[]): RecipientRow[] {
  return waIds.map((waId) => ({ waId }));
}

export async function postForm(route: string, fields: Record<string, string>, images: TestImage[] = []): Promise<HttpText> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const image of images) form.append('images', new Blob([new Uint8Array(image.bytes)], { type: image.type }), image.name);
  const res = await fetch(`${harness.baseUrl}${route}`, { method: 'POST', body: form });
  return { status: res.status, text: await res.text() };
}

export async function postJson(body: JsonBody): Promise<HttpText> {
  const res = await fetch(`${harness.baseUrl}${ROUTE_PROD}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, text: await res.text() };
}

/** Nada salió hacia Meta ni se registró en BD. */
export function expectNothingSent(): void {
  expect(uploadImageMediaMock).not.toHaveBeenCalled();
  expect(sendTextMock).not.toHaveBeenCalled();
  expect(sendImageMock).not.toHaveBeenCalled();
  expect(saveOutgoingMessageMock).not.toHaveBeenCalled();
}

/** 400 con el `message` exacto del contrato y sin ningún envío. */
export function expectRejected(response: HttpText, message: string): void {
  expect(response.status).toBe(400);
  expect(parseJson(response.text).message).toBe(message);
  expectNothingSent();
}

/** 500 sin internals: ni stack ni el detalle de la falla original. */
export function expectSafe500(response: HttpText): void {
  expect(response.status).toBe(500);
  expect(response.text).not.toContain(INTERNAL_DETAIL);
  expect(response.text).not.toMatch(/stack|at .*\.ts/i);
  expect(typeof parseJson(response.text).message).toBe('string');
}

function buildTestApp(diskStorageDir: string): express.Express {
  const app = express();
  app.use(express.json());
  app.post(ROUTE_PROD, broadcastUploadMiddleware, sendBroadcast);
  app.post(ROUTE_PERMISSIVE, multer({ storage: multer.memoryStorage() }).array('images'), sendBroadcast);
  app.post(ROUTE_DISK_STORAGE, multer({ dest: diskStorageDir }).array('images'), sendBroadcast);
  app.use(errorHandler);
  return app;
}

/** Colaboradores de Meta por defecto: subidas `media-1..n`, envíos con wamid y registro en `harness.sendLog`. */
function resetCollaborators(): void {
  vi.clearAllMocks();
  fakeDb.recipients = recipientsOf('5210000000001', '5210000000002');
  fakeDb.filters = [];
  fakeDb.failure = null;
  harness.sendLog = [];
  let uploads = 0;
  uploadImageMediaMock.mockImplementation(async () => {
    uploads += 1;
    return { id: `media-${uploads}` };
  });
  sendTextMock.mockImplementation(async (waId: string) => {
    harness.sendLog.push({ waId, kind: 'text' });
    return { messages: [{ id: `wamid-text-${waId}` }] };
  });
  sendImageMock.mockImplementation(async (waId: string, mediaId: string) => {
    harness.sendLog.push({ waId, kind: 'image', mediaId });
    return { messages: [{ id: `wamid-image-${waId}-${mediaId}` }] };
  });
}

/** Registra beforeAll/afterAll/beforeEach del arnés en el archivo de test que lo llama. */
export function useBroadcastHarness(): void {
  let server: Server;
  let originalCwd = '';
  let multerDiskDir = '';

  beforeAll(async () => {
    originalCwd = process.cwd();
    harness.decoyCwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'broadcast-decoy-cwd-')));
    process.chdir(harness.decoyCwd);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    multerDiskDir = fs.mkdtempSync(path.join(os.tmpdir(), 'broadcast-multer-disk-'));
    const app = buildTestApp(multerDiskDir);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
    harness.baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.chdir(originalCwd);
    fs.rmSync(path.dirname(path.dirname(uploadsPath)), { recursive: true, force: true });
    fs.rmSync(multerDiskDir, { recursive: true, force: true });
    fs.rmSync(harness.decoyCwd, { recursive: true, force: true });
  });

  beforeEach(resetCollaborators);
}
