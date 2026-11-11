// Tests HTTP de la revisión de contenido de los uploads del panel (spec-00 F4, Test 2). Regla: un upload se acepta
// por su CONTENIDO real (primeros bytes), no por el mimetype que declara el navegador; con varios archivos, uno
// inválido rechaza la petición entera → 400 { message } y el handler NO corre. Qué acepta cada upload:
// broadcast / weekly-tip / headerImage → jpeg|png|webp; gancho → jpeg|png; headerVideo → mp4 (y 3GP); CSV → texto.
// Los 6 middlewares exportados de routes/api/uploads.ts son los reales (multer real en memoria); el handler de cada
// ruta es un colaborador mínimo que solo cuenta si se llegó a ejecutar. HTTP real con fetch + FormData.
import express from 'express';
import type { RequestHandler } from 'express';
import type { Server } from 'http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  broadcastUploadMiddleware,
  creditsCsvUploadMiddleware,
  ganchoImagenUploadMiddleware,
  templateVideoUploadMiddleware,
  weeklyTipTemplateUploadMiddleware,
  weeklyTipUploadMiddleware
} from '../routes/api/uploads.js';

/** PNG real de 1×1 px. */
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
/** WebP real de 1×1 px. */
const WEBP_1X1 = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
/** Inicio real de un JPEG/JFIF. */
const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
/** Caja `ftyp` real de un MP4. */
const MP4_FTYP = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2')]);
/** Caja `ftyp` real de un 3GP. */
const THREE_GP_FTYP = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x14]), Buffer.from('ftyp3gp4'), Buffer.from([0, 0, 0, 0]), Buffer.from('3gp4')]);
/** GIF real: el mimetype image/gif pasa el primer filtro, pero el contenido ya no se acepta (F4). */
const GIF_HEAD = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00', 'latin1');
/** Contenido de texto con una marca: si aparece en un log, se filtró el contenido del archivo. */
const CONTENT_MARKER = 'CONTENT-MARKER-must-not-be-logged';
const FAKE_TEXT = Buffer.from(`esto es texto renombrado a imagen ${CONTENT_MARKER}`);
/** Nombre original con marca: tampoco debe loguearse. */
const FAKE_NAME = 'NAME-MARKER-must-not-be-logged.jpg';
/** CSV real de créditos. */
const REAL_CSV = Buffer.from('waId,nombre,monto\n5210000000000,José Pérez,1500.50\n', 'utf8');

const IMAGE_INVALID = 'El archivo no es una imagen válida (JPG, PNG o WebP).';
const GANCHO_INVALID = 'El archivo no es una imagen válida (JPG o PNG).';
const VIDEO_INVALID = 'El archivo no es un video válido (MP4 o 3GP).';
const CSV_INVALID = 'El archivo no es un CSV de texto válido.';

type UploadPart = { field: string; bytes: Buffer; mimetype: string; filename: string };
type HttpResult = { status: number; body: unknown };

let server: Server;
let baseUrl = '';
let handlerCalls = 0;
let capturedOutput: string[] = [];

/** Handler colaborador: solo registra que la petición pasó el middleware. */
const recordHandler: RequestHandler = (_req, res) => {
  handlerCalls += 1;
  res.status(200).json({ reached: true });
};

beforeAll(async () => {
  const app = express();
  app.post('/broadcast', broadcastUploadMiddleware, recordHandler);
  app.post('/weekly-tip', weeklyTipUploadMiddleware, recordHandler);
  app.post('/header-image', weeklyTipTemplateUploadMiddleware, recordHandler);
  app.post('/header-video', templateVideoUploadMiddleware, recordHandler);
  app.post('/credits-csv', creditsCsvUploadMiddleware, recordHandler);
  app.post('/gancho', ganchoImagenUploadMiddleware, recordHandler);
  server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  handlerCalls = 0;
  capturedOutput = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    capturedOutput.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(capture);
  vi.spyOn(process.stderr, 'write').mockImplementation(capture);
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      capturedOutput.push(args.map(String).join(' '));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** POST multipart real a `route` con las partes dadas. */
async function upload(route: string, parts: UploadPart[]): Promise<HttpResult> {
  const form = new FormData();
  for (const part of parts) {
    form.append(part.field, new Blob([new Uint8Array(part.bytes)], { type: part.mimetype }), part.filename);
  }
  const res = await fetch(`${baseUrl}${route}`, { method: 'POST', body: form });
  return { status: res.status, body: await res.json() };
}

function part(field: string, bytes: Buffer, mimetype: string, filename = 'archivo'): UploadPart {
  return { field, bytes, mimetype, filename };
}

/** Rechazo por contenido: 400 con el mensaje del upload y el handler no se ejecutó. */
function expectRejected(result: HttpResult, message: string): void {
  expect(result.status).toBe(400);
  expect(result.body).toEqual({ message });
  expect(handlerCalls).toBe(0);
}

/** Aceptado: llegó al handler. */
function expectAccepted(result: HttpResult): void {
  expect(result.status).toBe(200);
  expect(handlerCalls).toBe(1);
}

describe('imágenes de broadcast / consejo semanal (array `images`: jpeg|png|webp)', () => {
  it('texto renombrado .jpg y declarado image/jpeg → 400 y el handler NO corre', async () => {
    expectRejected(await upload('/broadcast', [part('images', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]), IMAGE_INVALID);
  });

  it.each([
    ['PNG real', PNG_1X1, 'image/png'],
    ['JPEG real', JPEG_HEAD, 'image/jpeg'],
    ['WebP real', WEBP_1X1, 'image/webp']
  ])('%s → pasa al handler', async (_label, bytes, mimetype) => {
    expectAccepted(await upload('/broadcast', [part('images', bytes, mimetype)]));
  });

  it('1 válido + 1 falso → 400 para la petición entera (el válido tampoco pasa)', async () => {
    const result = await upload('/broadcast', [part('images', PNG_1X1, 'image/png'), part('images', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]);
    expectRejected(result, IMAGE_INVALID);
  });

  it('GIF real declarado image/gif → 400 (GIF ya no se acepta)', async () => {
    expectRejected(await upload('/broadcast', [part('images', GIF_HEAD, 'image/gif')]), IMAGE_INVALID);
  });

  it('un MP4 declarado image/png → 400 (el contenido no es imagen)', async () => {
    expectRejected(await upload('/broadcast', [part('images', MP4_FTYP, 'image/png')]), IMAGE_INVALID);
  });

  it('consejo semanal: falso → 400; PNG real → pasa', async () => {
    expectRejected(await upload('/weekly-tip', [part('images', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]), IMAGE_INVALID);
    expectAccepted(await upload('/weekly-tip', [part('images', PNG_1X1, 'image/png')]));
  });

  it('el filtro de mimetype sigue primero: PNG real declarado text/plain → 400 y no llega al handler', async () => {
    const result = await upload('/broadcast', [part('images', PNG_1X1, 'text/plain')]);
    expect(result.status).toBe(400);
    expect(handlerCalls).toBe(0);
  });
});

describe('header de plantilla del consejo semanal (`headerImage`: jpeg|png|webp)', () => {
  it('texto declarado image/jpeg → 400; WebP real → pasa', async () => {
    expectRejected(await upload('/header-image', [part('headerImage', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]), IMAGE_INVALID);
    expectAccepted(await upload('/header-image', [part('headerImage', WEBP_1X1, 'image/webp')]));
  });
});

describe('imagen del gancho (`imagen`: solo jpeg|png)', () => {
  it('texto declarado image/png → 400', async () => {
    expectRejected(await upload('/gancho', [part('imagen', FAKE_TEXT, 'image/png', FAKE_NAME)]), GANCHO_INVALID);
  });

  it('un WebP real con mimetype de PNG → 400 (el gancho no acepta WebP)', async () => {
    expectRejected(await upload('/gancho', [part('imagen', WEBP_1X1, 'image/png')]), GANCHO_INVALID);
  });

  it.each([
    ['PNG real', PNG_1X1, 'image/png'],
    ['JPEG real', JPEG_HEAD, 'image/jpeg']
  ])('%s → pasa', async (_label, bytes, mimetype) => {
    expectAccepted(await upload('/gancho', [part('imagen', bytes, mimetype)]));
  });
});

describe('video del header (`headerVideo`: mp4, incluye 3GP)', () => {
  it('declarado video/mp4 sin caja ftyp → 400', async () => {
    expectRejected(await upload('/header-video', [part('headerVideo', FAKE_TEXT, 'video/mp4', 'video.mp4')]), VIDEO_INVALID);
  });

  it('un PNG real declarado video/mp4 → 400', async () => {
    expectRejected(await upload('/header-video', [part('headerVideo', PNG_1X1, 'video/mp4', 'video.mp4')]), VIDEO_INVALID);
  });

  it.each([
    ['MP4 real (ftyp)', MP4_FTYP, 'video/mp4'],
    ['3GP real (ftyp)', THREE_GP_FTYP, 'video/3gpp']
  ])('%s → pasa', async (_label, bytes, mimetype) => {
    expectAccepted(await upload('/header-video', [part('headerVideo', bytes, mimetype, 'video.mp4')]));
  });
});

describe('CSV de créditos (`file`: texto, sin bytes 0x00)', () => {
  it('binario (PNG real) declarado text/csv → 400', async () => {
    expectRejected(await upload('/credits-csv', [part('file', PNG_1X1, 'text/csv', 'creditos.csv')]), CSV_INVALID);
  });

  it('CSV real → pasa', async () => {
    expectAccepted(await upload('/credits-csv', [part('file', REAL_CSV, 'text/csv', 'creditos.csv')]));
  });
});

describe('nada del archivo se loguea (regla 3)', () => {
  it('rechazos por contenido no escriben ni el contenido ni el nombre original', async () => {
    await upload('/broadcast', [part('images', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]);
    await upload('/gancho', [part('imagen', FAKE_TEXT, 'image/png', FAKE_NAME)]);
    await upload('/header-image', [part('headerImage', FAKE_TEXT, 'image/jpeg', FAKE_NAME)]);

    const output = capturedOutput.join('\n');
    expect(output).not.toContain(CONTENT_MARKER);
    expect(output).not.toContain('NAME-MARKER');
  });
});
