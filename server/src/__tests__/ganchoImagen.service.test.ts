// ganchoImagen.service: findHookImage y saveHookImage, la imagen fija del encabezado de prox_credito_gancho
// (spec-12 ronda 5a). Reglas:
// - sin imagen subida → null; con una → su ruta, nombre, tipo y la URL pública con ?v=<fecha de modificación> (para que
//   el panel no muestre una versión vieja en caché);
// - "el archivo no está" → null: ENOENT y, desde la 5a (WD 2026-12-07, cambio aceptado, igual que en las fotos de
//   prospectos), también ENOTDIR (una parte de la ruta no es carpeta). Antes de la 5a, ENOTDIR subía como error;
// - cualquier otra falla del disco es nuestra y sube (§9);
// - guardar reemplaza: escribe la nueva, borra la del otro formato y solo queda una vigente; crea la carpeta si falta.
// Disco real en una carpeta temporal; `config/paths.js` se reemplaza por caso para apuntar uploads ahí.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GanchoUploadsRootInput } from './helpers/prospectTest.types.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'gancho-imagen-test-'));
const UPLOADS = path.join(ROOT, 'uploads');
const PILOTO_DIR = path.join(UPLOADS, 'piloto');
const NOT_A_DIR = path.join(ROOT, 'no-es-carpeta');
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
/** Fecha de modificación fija del archivo: la URL lleva sus milisegundos. */
const MODIFIED_AT = new Date('2026-12-01T12:00:00.000Z');

/** Carga el service con uploads apuntando a la carpeta del caso (la ruta de la imagen se arma al importar). */
async function loadGanchoImagen(input: GanchoUploadsRootInput) {
  vi.resetModules();
  vi.doMock('../config/paths.js', () => ({
    resolveUploadsPath: (...segments: string[]) => path.join(input.uploadsPath, ...segments)
  }));
  return import('../services/ganchoImagen.service.js');
}

beforeEach(() => {
  fs.rmSync(UPLOADS, { recursive: true, force: true });
  fs.writeFileSync(NOT_A_DIR, 'archivo');
});

afterEach(() => {
  vi.doUnmock('../config/paths.js');
  if (fs.existsSync(PILOTO_DIR)) fs.chmodSync(PILOTO_DIR, 0o755);
});

afterAll(() => {
  fs.rmSync(ROOT, { recursive: true, force: true });
});

describe('findHookImage', () => {
  it('todavía no se ha subido ninguna → null', async () => {
    const { findHookImage } = await loadGanchoImagen({ uploadsPath: UPLOADS });
    expect(await findHookImage()).toBeNull();
  });

  it.each([
    ['PNG', 'prox_credito_gancho.png', 'image/png'],
    ['JPG', 'prox_credito_gancho.jpg', 'image/jpeg']
  ])('hay una %s → su ruta, nombre, tipo y URL pública con ?v=<milisegundos de su modificación>', async (_label, filename, mimeType) => {
    fs.mkdirSync(PILOTO_DIR, { recursive: true });
    fs.writeFileSync(path.join(PILOTO_DIR, filename), PNG_BYTES);
    fs.utimesSync(path.join(PILOTO_DIR, filename), MODIFIED_AT, MODIFIED_AT);
    const { findHookImage } = await loadGanchoImagen({ uploadsPath: UPLOADS });
    expect(await findHookImage()).toStrictEqual({
      path: path.join(PILOTO_DIR, filename),
      filename,
      mimeType,
      url: `/uploads/piloto/${filename}?v=1796126400000`
    });
  });

  it('una parte de la ruta no es carpeta (ENOTDIR) → null, igual que "no existe" (5a, cambio aceptado por WD)', async () => {
    const { findHookImage } = await loadGanchoImagen({ uploadsPath: NOT_A_DIR });
    expect(await findHookImage()).toBeNull();
  });

  it.skipIf(process.getuid?.() === 0)('otra falla del disco (carpeta sin permiso) → sube el error', async () => {
    fs.mkdirSync(PILOTO_DIR, { recursive: true });
    fs.chmodSync(PILOTO_DIR, 0o000);
    const { findHookImage } = await loadGanchoImagen({ uploadsPath: UPLOADS });
    await expect(findHookImage()).rejects.toMatchObject({ code: 'EACCES' });
  });
});

describe('saveHookImage', () => {
  it('sin carpeta todavía → la crea, escribe la imagen y la devuelve como la vigente', async () => {
    const { saveHookImage } = await loadGanchoImagen({ uploadsPath: UPLOADS });
    const guardada = await saveHookImage({ buffer: PNG_BYTES, mimeType: 'image/png' });
    expect(guardada).toMatchObject({ path: path.join(PILOTO_DIR, 'prox_credito_gancho.png'), filename: 'prox_credito_gancho.png', mimeType: 'image/png' });
    expect(guardada.url.startsWith('/uploads/piloto/prox_credito_gancho.png?v=')).toBe(true);
    expect(fs.readFileSync(path.join(PILOTO_DIR, 'prox_credito_gancho.png'))).toStrictEqual(PNG_BYTES);
  });

  it('había una PNG y se sube una JPG → queda solo la JPG (una sola vigente)', async () => {
    const { saveHookImage, findHookImage } = await loadGanchoImagen({ uploadsPath: UPLOADS });
    await saveHookImage({ buffer: PNG_BYTES, mimeType: 'image/png' });
    const guardada = await saveHookImage({ buffer: JPG_BYTES, mimeType: 'image/jpeg' });
    expect(fs.readdirSync(PILOTO_DIR)).toStrictEqual(['prox_credito_gancho.jpg']);
    expect(fs.readFileSync(path.join(PILOTO_DIR, 'prox_credito_gancho.jpg'))).toStrictEqual(JPG_BYTES);
    expect(guardada.mimeType).toBe('image/jpeg');
    expect(await findHookImage()).toStrictEqual(guardada);
  });
});
