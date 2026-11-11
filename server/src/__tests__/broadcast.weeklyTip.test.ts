// Tests HTTP de POST /api/broadcast/weekly-tip (spec-01 0c Parte C, cobertura de la Parte A). El esperado sale del
// spec y del contrato de broadcastWeeklyTip en HEAD: mismos mensajes de 400 (ahora con `code`), mismo filtro de
// audiencia y tope de 5000 (el 400 sale ANTES de subir nada a Meta: reordenamiento aceptado), envío SECUENCIAL con
// 700 ms entre destinatarios, registro `template` con mediaUrl /uploads/template/…, máx. 50 failures, y el 500
// genérico del errorHandler sin `console`.
// HTTP real (fetch + multipart + multer real) contra el broadcastWeeklyTip real; se aíslan solo los colaboradores:
// whatsapp.service (Meta), Conversation.find (BD), saveOutgoingMessage (BD) y `sleep` (para no esperar 700 ms).
// No se monta broadcastRouter: su rate limit (2/min) y requireAuth no son la pieza bajo prueba. supertest no está
// instalado (no se agregan dependencias sin aprobación de WD): se usa fetch contra un puerto efímero.
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';
import express from 'express';
import multer from 'multer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse. Valores de prueba ANTES de cualquier import y dotenv
// neutralizado para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/broadcast-weekly-tip-test';
  process.env.JWT_SECRET = 'test-jwt-secret-weekly-tip';
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

vi.mock('../models/Conversation.js', async () => {
  const { fakeConversationFind } = await import('./helpers/broadcastMocks.js');
  return { Conversation: { find: fakeConversationFind } };
});

vi.mock('../services/whatsapp.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/whatsapp.service.js')>()),
  sendTemplateConsejoSemanal: vi.fn(),
  uploadWhatsAppMediaImage: vi.fn()
}));

vi.mock('../services/context.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/context.service.js')>()),
  saveOutgoingMessage: vi.fn()
}));

vi.mock('../utils/sleep.js', () => ({ sleep: vi.fn() }));

// El preview del header se guarda en resolveUploadsPath("template") → tmp dir.
vi.mock('../config/paths.js', async (importOriginal) => {
  const { withTmpUploads } = await import('./helpers/broadcastMocks.js');
  return withTmpUploads(await importOriginal<typeof import('../config/paths.js')>(), 'broadcast-weekly-tip-test-');
});

import { resolveUploadsPath, uploadsPath } from '../config/paths.js';
import { broadcastWeeklyTip } from '../controllers/broadcast.controller.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { weeklyTipTemplateUploadMiddleware } from '../routes/api/uploads.js';
import { saveOutgoingMessage } from '../services/context.service.js';
import { sendTemplateConsejoSemanal, uploadWhatsAppMediaImage } from '../services/whatsapp.service.js';
import { sleep } from '../utils/sleep.js';
import { fakeDb } from './helpers/broadcastMocks.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { parseJson } from './helpers/json.js';

const sendTemplateMock = vi.mocked(sendTemplateConsejoSemanal);
const uploadHeaderMock = vi.mocked(uploadWhatsAppMediaImage);
const saveOutgoingMessageMock = vi.mocked(saveOutgoingMessage);
const sleepMock = vi.mocked(sleep);

/** Topes del contrato. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_RECIPIENTS = 5000;
const MAX_FAILURES_LISTED = 50;
/** Pausa entre destinatarios del consejo semanal (ritmo de plantillas, NO cambia). */
const WEEKLY_TIP_DELAY_MS = 700;

const MEDIA_ID = 'meta-media-header-1';
const INTERNAL_DETAIL = 'INTERNAL-META-DETAIL-must-not-leak';
/** PNG real de 1×1 px (la ruta de producción revisa el contenido real, spec-00 F4). */
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** Producción: multer real de headerImage → broadcastWeeklyTip → errorHandler. */
const ROUTE_PROD = '/prod/broadcast/weekly-tip';
/** Multer permisivo (sin filtro ni tope): alcanza las validaciones propias del controller (MIME, tamaño). */
const ROUTE_PERMISSIVE = '/permissive/broadcast/weekly-tip';
/** Multer con diskStorage: entrega el archivo SIN `buffer`. */
const ROUTE_DISK_STORAGE = '/disk-storage/broadcast/weekly-tip';

type HeaderFile = { bytes: Buffer; type: string; name: string };

let server: Server;
let baseUrl = '';
let multerDiskDir = '';
/** Orden real de los envíos y las pausas, para probar la secuencia. */
let timeline: string[] = [];
let inFlight = 0;
let maxInFlight = 0;

const PNG_HEADER: HeaderFile = { bytes: PNG_1X1, type: 'image/png', name: 'consejo.png' };

async function postWeeklyTip(route: string, fields: Record<string, string>, header?: HeaderFile): Promise<HttpText> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (header) form.append('headerImage', new Blob([new Uint8Array(header.bytes)], { type: header.type }), header.name);
  const res = await fetch(`${baseUrl}${route}`, { method: 'POST', body: form });
  return { status: res.status, text: await res.text() };
}

function recipientsOf(...waIds: string[]): Array<{ waId?: string }> {
  return waIds.map((waId) => ({ waId }));
}

function previewFiles(): string[] {
  const dir = resolveUploadsPath('template');
  return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
}

/** Nada salió a Meta, no se guardó preview ni se registró nada. */
function expectNothingSent(): void {
  expect(uploadHeaderMock).not.toHaveBeenCalled();
  expect(sendTemplateMock).not.toHaveBeenCalled();
  expect(saveOutgoingMessageMock).not.toHaveBeenCalled();
  expect(previewFiles()).toEqual([]);
}

/** 400 con `message` y `code` del contrato, sin ningún envío. */
function expectRejected(response: HttpText, code: string, message: string): void {
  expect(response.status).toBe(400);
  expect(parseJson(response.text)).toEqual({ message, code });
  expectNothingSent();
}

beforeAll(async () => {
  multerDiskDir = fs.mkdtempSync(path.join(os.tmpdir(), 'weekly-tip-multer-disk-'));
  const app = express();
  app.post(ROUTE_PROD, weeklyTipTemplateUploadMiddleware, broadcastWeeklyTip);
  app.post(ROUTE_PERMISSIVE, multer({ storage: multer.memoryStorage() }).single('headerImage'), broadcastWeeklyTip);
  app.post(ROUTE_DISK_STORAGE, multer({ dest: multerDiskDir }).single('headerImage'), broadcastWeeklyTip);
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
  fs.rmSync(path.dirname(path.dirname(uploadsPath)), { recursive: true, force: true });
  fs.rmSync(multerDiskDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.clearAllMocks();
  fs.rmSync(resolveUploadsPath('template'), { recursive: true, force: true });
  fakeDb.recipients = recipientsOf('5210000000001', '5210000000002');
  fakeDb.filters = [];
  fakeDb.failure = null;
  timeline = [];
  inFlight = 0;
  maxInFlight = 0;
  // El logger escribe a stderr: se captura para no ensuciar la salida.
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  uploadHeaderMock.mockResolvedValue(MEDIA_ID);
  sleepMock.mockImplementation(async (ms: number) => {
    timeline.push(`sleep:${ms}`);
  });
  sendTemplateMock.mockImplementation(async (waId: string) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    timeline.push(`send:${waId}`);
    await new Promise<void>((resolve) => setImmediate(resolve));
    inFlight -= 1;
    return { messages: [{ id: `wamid-tip-${waId}` }] };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/broadcast/weekly-tip · 400 del contrato (message + code, sin subir ni enviar nada)', () => {
  it('sin archivo → HEADER_IMAGE_REQUIRED', async () => {
    expectRejected(await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }), 'HEADER_IMAGE_REQUIRED', 'headerImage is required');
  });

  it('archivo sin buffer en memoria → HEADER_IMAGE_REQUIRED', async () => {
    const response = await postWeeklyTip(ROUTE_DISK_STORAGE, { audience: 'SUSCRITO' }, PNG_HEADER);
    expectRejected(response, 'HEADER_IMAGE_REQUIRED', 'headerImage is required');
  });

  it('MIME que no es image/* → INVALID_IMAGE_TYPE', async () => {
    const pdf: HeaderFile = { bytes: Buffer.from('%PDF-1.4'), type: 'application/pdf', name: 'doc.pdf' };
    const response = await postWeeklyTip(ROUTE_PERMISSIVE, { audience: 'SUSCRITO' }, pdf);
    expectRejected(response, 'INVALID_IMAGE_TYPE', 'only images are allowed');
  });

  it(`imagen de ${MAX_IMAGE_BYTES} + 1 bytes → IMAGE_TOO_LARGE`, async () => {
    const big: HeaderFile = { bytes: Buffer.alloc(MAX_IMAGE_BYTES + 1), type: 'image/png', name: 'big.png' };
    const response = await postWeeklyTip(ROUTE_PERMISSIVE, { audience: 'SUSCRITO' }, big);
    expectRejected(response, 'IMAGE_TOO_LARGE', 'image too large');
  });

  it.each([undefined, '', 'OTRO'])('audience = %j → INVALID_AUDIENCE', async (audience) => {
    const fields: Record<string, string> = audience === undefined ? {} : { audience };
    const response = await postWeeklyTip(ROUTE_PROD, fields, PNG_HEADER);
    expectRejected(response, 'INVALID_AUDIENCE', 'audience must be SUSCRITO or NO_SUSCRITO');
  });

  it('los 400 de entrada salen antes de buscar destinatarios', async () => {
    await postWeeklyTip(ROUTE_PROD, { audience: 'OTRO' }, PNG_HEADER);
    expect(fakeDb.filters).toEqual([]);
  });

  it(`más de ${MAX_RECIPIENTS} destinatarios → TOO_MANY_RECIPIENTS SIN subir el header a Meta ni guardar preview`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_RECIPIENTS + 1 }, (_, i) => ({ waId: `52100${i}` }));
    const response = await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expectRejected(response, 'TOO_MANY_RECIPIENTS', 'too many recipients');
  });
});

describe('POST /api/broadcast/weekly-tip · audiencia', () => {
  it("SUSCRITO → filtro subscriptionStatus: 'SUSCRITO'", async () => {
    await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(fakeDb.filters).toEqual([{ subscriptionStatus: 'SUSCRITO' }]);
  });

  it("' no_suscrito ' se normaliza (trim + mayúsculas) → NO_SUSCRITO y filtro $ne 'SUSCRITO'", async () => {
    const response = await postWeeklyTip(ROUTE_PROD, { audience: ' no_suscrito ' }, PNG_HEADER);
    expect(parseJson(response.text).audience).toBe('NO_SUSCRITO');
    expect(fakeDb.filters).toEqual([{ subscriptionStatus: { $ne: 'SUSCRITO' } }]);
  });

  it(`exactamente ${MAX_RECIPIENTS} destinatarios se acepta`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_RECIPIENTS }, (_, i) => ({ waId: `52100${i}` }));
    const response = await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(response.status).toBe(200);
    expect(parseJson(response.text).sent).toBe(MAX_RECIPIENTS);
  });
});

describe('POST /api/broadcast/weekly-tip · envío', () => {
  it('200 con exactamente { audience, recipients, sent, failed, failures }', async () => {
    const response = await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(response.status).toBe(200);
    expect(parseJson(response.text)).toEqual({ audience: 'SUSCRITO', recipients: 2, sent: 2, failed: 0, failures: [] });
  });

  it('el header se sube a Meta UNA vez y cada destinatario recibe la plantilla con ese mediaId', async () => {
    fakeDb.recipients = recipientsOf('5210000000001', '5210000000002', '5210000000003');
    await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(uploadHeaderMock).toHaveBeenCalledTimes(1);
    expect(uploadHeaderMock).toHaveBeenCalledWith(expect.objectContaining({ mimeType: 'image/png' }));
    expect(sendTemplateMock.mock.calls.map(([waId, mediaId]) => [waId, mediaId])).toEqual([
      ['5210000000001', MEDIA_ID],
      ['5210000000002', MEDIA_ID],
      ['5210000000003', MEDIA_ID]
    ]);
  });

  it(`secuencial: nunca más de 1 envío en vuelo y una pausa de ${WEEKLY_TIP_DELAY_MS} ms entre destinatarios`, async () => {
    fakeDb.recipients = recipientsOf('5210000000001', '5210000000002', '5210000000003');
    await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(maxInFlight).toBe(1);
    const sends = timeline.flatMap((event, index) => (event.startsWith('send:') ? [index] : []));
    expect(sends).toHaveLength(3);
    for (let i = 1; i < sends.length; i += 1) {
      expect(timeline.slice(sends[i - 1] + 1, sends[i])).toEqual([`sleep:${WEEKLY_TIP_DELAY_MS}`]);
    }
    // Como en HEAD: una pausa después de CADA destinatario enviado, el último incluido (3 envíos → 3 pausas).
    expect(sleepMock).toHaveBeenCalledTimes(3);
    expect(sleepMock.mock.calls.every(([ms]) => ms === WEEKLY_TIP_DELAY_MS)).toBe(true);
  });

  it('registra cada envío: type "template", text "", mediaUrl /uploads/template/<archivo>, mimeType y messageId', async () => {
    fakeDb.recipients = recipientsOf('5210000000001');
    await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(saveOutgoingMessageMock).toHaveBeenCalledTimes(1);
    expect(saveOutgoingMessageMock).toHaveBeenCalledWith(expect.objectContaining({
      waId: '5210000000001',
      text: '',
      type: 'template',
      mediaUrl: expect.stringMatching(/^\/uploads\/template\/[^/]+$/),
      mimeType: 'image/png',
      messageId: 'wamid-tip-5210000000001'
    }));
  });

  it('el mediaUrl registrado apunta al preview guardado en uploads/template con los bytes del header', async () => {
    fakeDb.recipients = recipientsOf('5210000000001');
    await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    const mediaUrl = String(saveOutgoingMessageMock.mock.calls[0]?.[0].mediaUrl ?? '');
    const filename = mediaUrl.replace(/^\/uploads\/template\//, '');
    expect(filename).not.toBe('');
    expect(fs.readFileSync(path.join(resolveUploadsPath('template'), filename)).equals(PNG_1X1)).toBe(true);
  });

  it('un destinatario que falla no detiene a los demás: failed +1 y su waId en failures', async () => {
    fakeDb.recipients = recipientsOf('5210000000001', '5210000000002', '5210000000003');
    sendTemplateMock.mockImplementation(async (waId: string) => {
      if (waId === '5210000000002') throw new Error(INTERNAL_DETAIL);
      return { messages: [{ id: `wamid-tip-${waId}` }] };
    });
    const response = await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);
    expect(parseJson(response.text)).toEqual({
      audience: 'SUSCRITO', recipients: 3, sent: 2, failed: 1, failures: ['5210000000002']
    });
  });

  it(`failures se corta en ${MAX_FAILURES_LISTED} aunque fallen más`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_FAILURES_LISTED + 10 }, (_, i) => ({ waId: `52100${i}` }));
    sendTemplateMock.mockRejectedValue(new Error(INTERNAL_DETAIL));
    const body = parseJson((await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER)).text);
    expect(body.failed).toBe(MAX_FAILURES_LISTED + 10);
    expect(body.sent).toBe(0);
    expect(Array.isArray(body.failures) && body.failures.length).toBe(MAX_FAILURES_LISTED);
  });

  it('destinatario sin waId (vacío o solo espacios) se salta: no cuenta como sent ni failed', async () => {
    fakeDb.recipients = [{ waId: '5210000000001' }, { waId: '   ' }, {}];
    const body = parseJson((await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER)).text);
    expect(sendTemplateMock).toHaveBeenCalledTimes(1);
    expect(body).toEqual({ audience: 'SUSCRITO', recipients: 3, sent: 1, failed: 0, failures: [] });
  });
});

describe('POST /api/broadcast/weekly-tip · error inesperado → 500 genérico', () => {
  it.each([
    ['falla la subida del header a Meta', () => uploadHeaderMock.mockRejectedValueOnce(new Error(INTERNAL_DETAIL))],
    ['falla la búsqueda de destinatarios (BD)', () => {
      fakeDb.failure = new Error(INTERNAL_DETAIL);
    }]
  ])('%s → 500 { message: "Error interno del servidor" }, sin internals, sin console y sin envíos', async (_label, makeItFail) => {
    const consoleSpies = (['log', 'info', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method));
    makeItFail();
    const response = await postWeeklyTip(ROUTE_PROD, { audience: 'SUSCRITO' }, PNG_HEADER);

    expect(response.status).toBe(500);
    expect(parseJson(response.text)).toEqual({ message: 'Error interno del servidor' });
    expect(response.text).not.toContain(INTERNAL_DETAIL);
    expect(sendTemplateMock).not.toHaveBeenCalled();
    expect(saveOutgoingMessageMock).not.toHaveBeenCalled();
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });
});
