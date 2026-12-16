// Tests HTTP de la revisión de contenido de los uploads del panel (spec-00 F4, Test 2). Regla: un upload se acepta
// por su CONTENIDO real (primeros bytes), no por el mimetype que declara el navegador; un archivo inválido → 400
// { message } y el handler NO corre. Qué acepta cada upload: gancho → jpeg|png; headerVideo → mp4 (y 3GP); CSV → texto.
// Los 3 middlewares exportados de routes/api/uploads.ts son los reales (multer real en memoria); el handler de cada
// ruta es un colaborador mínimo que solo cuenta si se llegó a ejecutar. HTTP real con fetch + FormData.
// spec-09: además, los topes de tamaño (16 MB video, 5 MB CSV y gancho) y de cantidad (1 archivo) con su valor literal.
// spec-08 (declarado): los uploads de broadcast y del consejo semanal (y su regla jpeg|png|webp con varios archivos) se
// borraron con su código; la regla "el filtro de mimetype va antes que el contenido" se fija ahora sobre el gancho.
// spec-55 E2 (cambio declarado): sin imagen única del gancho; el middleware se llama levelImageUploadMiddleware (imagen
// de nivel) con la misma regla.
import express from 'express';
import type { RequestHandler } from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { creditsCsvUploadMiddleware, levelImageUploadMiddleware, templateVideoUploadMiddleware } from '../routes/api/uploads.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import { startHttpTestServer, stopHttpTestServer } from './helpers/httpTestServer.js';
import type { HttpTestServer } from './helpers/httpTestServer.types.js';
import type { SizedFileInput, UploadAcceptedInput, UploadRejectedInput, UploadRequestInput } from './helpers/uploadsContent.types.js';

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
/** Contenido de texto con una marca: si aparece en un log, se filtró el contenido del archivo. */
const CONTENT_MARKER = 'CONTENT-MARKER-must-not-be-logged';
const FAKE_TEXT = Buffer.from(`esto es texto renombrado a imagen ${CONTENT_MARKER}`);
/** Nombre original con marca: tampoco debe loguearse. */
const FAKE_NAME = 'NAME-MARKER-must-not-be-logged.jpg';
/** CSV real de créditos. */
const REAL_CSV = Buffer.from('waId,nombre,monto\n5210000000000,José Pérez,1500.50\n', 'utf8');

const GANCHO_INVALID = 'El archivo no es una imagen válida (JPG o PNG).';
const VIDEO_INVALID = 'El archivo no es un video válido (MP4 o 3GP).';
const CSV_INVALID = 'El archivo no es un CSV de texto válido.';

let testServer: HttpTestServer;
let handlerCalls = 0;
let capturedOutput: string[] = [];

/** Handler colaborador: solo registra que la petición pasó el middleware. */
const recordHandler: RequestHandler = (_req, res) => {
  handlerCalls += 1;
  res.status(200).json({ reached: true });
};

beforeAll(async () => {
  const app = express();
  app.post('/header-video', templateVideoUploadMiddleware, recordHandler);
  app.post('/credits-csv', creditsCsvUploadMiddleware, recordHandler);
  app.post('/gancho', levelImageUploadMiddleware, recordHandler);
  testServer = await startHttpTestServer({ handler: app });
});

afterAll(async () => {
  await stopHttpTestServer(testServer);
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

/** POST multipart real a la ruta con los archivos dados. */
async function upload(input: UploadRequestInput): Promise<HttpText> {
  const form = new FormData();
  for (const part of input.parts) {
    form.append(part.field, new Blob([new Uint8Array(part.bytes)], { type: part.mimetype }), part.filename);
  }
  const res = await fetch(`${testServer.baseUrl}${input.route}`, { method: 'POST', body: form });
  return { status: res.status, text: await res.text() };
}

/** Archivo de exactamente `bytes`: la cabecera real del tipo y relleno con `fill`. */
function sizedFile(input: SizedFileInput): Buffer {
  return Buffer.concat([input.header, Buffer.alloc(input.bytes - input.header.length, input.fill)]);
}

/** Rechazo por contenido: 400 con el mensaje del upload y el handler no se ejecutó. */
function expectRejected(input: UploadRejectedInput): void {
  expect(input.result).toStrictEqual({ status: 400, text: JSON.stringify({ message: input.message }) });
  expect(handlerCalls).toBe(0);
}

/** Aceptado: llegó al handler. */
function expectAccepted(input: UploadAcceptedInput): void {
  expect(input.result.status).toBe(200);
  expect(handlerCalls).toBe(1);
}

describe('imagen del gancho (`imagen`: solo jpeg|png)', () => {
  it('texto declarado image/png → 400 y el handler NO corre', async () => {
    const result = await upload({ route: '/gancho', parts: [{ field: 'imagen', bytes: FAKE_TEXT, mimetype: 'image/png', filename: FAKE_NAME }] });
    expectRejected({ result, message: GANCHO_INVALID });
  });

  it('un WebP real con mimetype de PNG → 400 (el gancho no acepta WebP)', async () => {
    const result = await upload({ route: '/gancho', parts: [{ field: 'imagen', bytes: WEBP_1X1, mimetype: 'image/png', filename: 'archivo' }] });
    expectRejected({ result, message: GANCHO_INVALID });
  });

  it.each([
    ['PNG real', PNG_1X1, 'image/png'],
    ['JPEG real', JPEG_HEAD, 'image/jpeg']
  ])('%s → pasa', async (_label, bytes, mimetype) => {
    expectAccepted({ result: await upload({ route: '/gancho', parts: [{ field: 'imagen', bytes, mimetype, filename: 'archivo' }] }) });
  });

  it('el filtro de mimetype va primero: PNG real declarado text/plain → 400 y no llega al handler', async () => {
    const result = await upload({ route: '/gancho', parts: [{ field: 'imagen', bytes: PNG_1X1, mimetype: 'text/plain', filename: 'archivo' }] });
    expect(result.status).toBe(400);
    expect(handlerCalls).toBe(0);
  });
});

describe('video del header (`headerVideo`: mp4, incluye 3GP)', () => {
  it('declarado video/mp4 sin caja ftyp → 400', async () => {
    const result = await upload({ route: '/header-video', parts: [{ field: 'headerVideo', bytes: FAKE_TEXT, mimetype: 'video/mp4', filename: 'video.mp4' }] });
    expectRejected({ result, message: VIDEO_INVALID });
  });

  it('un PNG real declarado video/mp4 → 400', async () => {
    const result = await upload({ route: '/header-video', parts: [{ field: 'headerVideo', bytes: PNG_1X1, mimetype: 'video/mp4', filename: 'video.mp4' }] });
    expectRejected({ result, message: VIDEO_INVALID });
  });

  it.each([
    ['MP4 real (ftyp)', MP4_FTYP, 'video/mp4'],
    ['3GP real (ftyp)', THREE_GP_FTYP, 'video/3gpp']
  ])('%s → pasa', async (_label, bytes, mimetype) => {
    expectAccepted({ result: await upload({ route: '/header-video', parts: [{ field: 'headerVideo', bytes, mimetype, filename: 'video.mp4' }] }) });
  });
});

describe('CSV de créditos (`file`: texto, sin bytes 0x00)', () => {
  it('binario (PNG real) declarado text/csv → 400', async () => {
    const result = await upload({ route: '/credits-csv', parts: [{ field: 'file', bytes: PNG_1X1, mimetype: 'text/csv', filename: 'creditos.csv' }] });
    expectRejected({ result, message: CSV_INVALID });
  });

  it('CSV real → pasa', async () => {
    expectAccepted({ result: await upload({ route: '/credits-csv', parts: [{ field: 'file', bytes: REAL_CSV, mimetype: 'text/csv', filename: 'creditos.csv' }] }) });
  });
});

// spec-09: tamaños y cantidad con su valor LITERAL de hoy (CLAUDE.md §4). Pasarse del tamaño → 413 con el texto de cada
// upload; exactamente el tope → pasa. Un solo archivo por petición (el 2º → 400 de multer).
describe('topes de tamaño y cantidad (spec-09)', () => {
  it.each([
    { label: 'video (16 MB)', route: '/header-video', field: 'headerVideo', header: MP4_FTYP, mimetype: 'video/mp4', maxBytes: 16 * 1024 * 1024, tooLarge: 'Video demasiado grande. Máximo 16MB.' },
    { label: 'CSV de créditos (5 MB)', route: '/credits-csv', field: 'file', header: REAL_CSV, mimetype: 'text/csv', maxBytes: 5 * 1024 * 1024, tooLarge: 'Archivo demasiado grande. Máximo 5MB.' },
    { label: 'imagen del gancho (5 MB)', route: '/gancho', field: 'imagen', header: PNG_1X1, mimetype: 'image/png', maxBytes: 5 * 1024 * 1024, tooLarge: 'Imagen demasiado grande. Máximo 5MB.' }
  ])('$label: exactamente el tope pasa; un byte más → 413', async (row) => {
    const fill = row.mimetype === 'text/csv' ? 0x61 : 0x00;
    const atLimit = sizedFile({ header: row.header, bytes: row.maxBytes, fill });
    const overLimit = sizedFile({ header: row.header, bytes: row.maxBytes + 1, fill });
    expectAccepted({ result: await upload({ route: row.route, parts: [{ field: row.field, bytes: atLimit, mimetype: row.mimetype, filename: 'archivo' }] }) });
    handlerCalls = 0;
    const result = await upload({ route: row.route, parts: [{ field: row.field, bytes: overLimit, mimetype: row.mimetype, filename: 'archivo' }] });
    expect(result).toStrictEqual({ status: 413, text: JSON.stringify({ message: row.tooLarge }) });
    expect(handlerCalls).toBe(0);
  });

  // spec-60 H2 (cambio declarado): un error de multer que no es de tamaño ya no sale en inglés; responde el texto de
  // respaldo del upload ("Error al subir imagen" para la imagen del nivel). Antes: "Too many files".
  it('dos archivos en la misma petición → 400 "Error al subir imagen" y no llega al handler', async () => {
    const part = { field: 'imagen', bytes: PNG_1X1, mimetype: 'image/png', filename: 'archivo' };
    const result = await upload({ route: '/gancho', parts: [part, part] });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify({ message: 'Error al subir imagen' }) });
    expect(handlerCalls).toBe(0);
  });
});

describe('nada del archivo se loguea (regla 3)', () => {
  it('rechazos por contenido no escriben ni el contenido ni el nombre original', async () => {
    await upload({ route: '/gancho', parts: [{ field: 'imagen', bytes: FAKE_TEXT, mimetype: 'image/png', filename: FAKE_NAME }] });
    await upload({ route: '/header-video', parts: [{ field: 'headerVideo', bytes: FAKE_TEXT, mimetype: 'video/mp4', filename: FAKE_NAME }] });
    await upload({ route: '/credits-csv', parts: [{ field: 'file', bytes: PNG_1X1, mimetype: 'text/csv', filename: FAKE_NAME }] });

    const output = capturedOutput.join('\n');
    expect(output).not.toContain(CONTENT_MARKER);
    expect(output).not.toContain('NAME-MARKER');
  });
});
