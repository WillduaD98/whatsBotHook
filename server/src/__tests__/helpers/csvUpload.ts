// La ruta de carga de CSV de créditos en un servidor de prueba (spec-56 E1b-2): el middleware de upload real (multer),
// el handler real con asyncHandler y el errorHandler, como en el router de créditos; y el POST multipart con el archivo.
// Lo comparten la carga (credits.upload), la vista previa (credits.preview) y la aplicación (clientNumberApply.routes).
import express from 'express';
import { errorHandler } from '../../middleware/errorHandler.js';
import { creditsCsvUploadMiddleware } from '../../routes/api/uploads.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type { HttpText } from './broadcastTest.types.js';
import type { CsvPostInput, CsvRouteInput } from './credits.types.js';
import { startHttpTestServer } from './httpTestServer.js';
import type { HttpTestServer } from './httpTestServer.types.js';

/** Levanta `POST /api<path>` con el upload real, el handler y el errorHandler. */
export async function startCsvRouteServer(input: CsvRouteInput): Promise<HttpTestServer> {
  const app = express();
  app.post(`/api${input.path}`, creditsCsvUploadMiddleware, asyncHandler({ handler: input.handler }));
  app.use(errorHandler);
  return startHttpTestServer({ handler: app });
}

/** POST multipart real con el CSV en el campo `file` (sin archivo si `csv` es `null`) y sus campos de texto, si trae. */
export async function postCsv(input: CsvPostInput): Promise<HttpText> {
  const form = new FormData();
  if (input.csv === null) form.append('note', 'sin archivo');
  else form.append('file', new Blob([input.csv], { type: 'text/csv' }), 'creditos.csv');
  for (const [name, value] of Object.entries(input.fields ?? {})) form.append(name, value);
  const res = await fetch(`${input.baseUrl}/api${input.path}`, { method: 'POST', body: form });
  return { status: res.status, text: await res.text() };
}
