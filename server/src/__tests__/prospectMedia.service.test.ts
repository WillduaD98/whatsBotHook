// readProspectMedia (spec-12): lee del disco la foto o el comprobante que mandó el prospecto. Reglas:
// - archivo presente → sus bytes;
// - "el archivo no está" → null (el paso lo trata como si no hubiera llegado): ENOENT y, desde la ronda 4 (decisión C
//   de WD, efecto aceptado), también ENOTDIR (una parte de la ruta no es carpeta);
// - cualquier otra falla del disco es nuestra y sube (§9);
// - los logs no llevan la ruta ni el nombre del archivo (§22).
// Disco real en una carpeta temporal; `config/paths.js` se reemplaza por caso para apuntar `privateMediaPath` ahí.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProspectMediaRootInput } from './helpers/prospectTest.types.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'prospect-media-test-'));
const MEDIA_DIR = path.join(ROOT, 'private-media');
const NOT_A_DIR = path.join(ROOT, 'no-es-carpeta');
const FILENAME = '5214771234567-1700000000000-foto1.jpg';
const BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x66]);

let logged: string[] = [];

/** Carga readProspectMedia con `privateMediaPath` apuntando a la carpeta del caso. */
async function loadReadProspectMedia(input: ProspectMediaRootInput) {
  vi.resetModules();
  vi.doMock('../config/paths.js', () => ({ privateMediaPath: input.privateMediaPath }));
  const { readProspectMedia } = await import('../services/prospectMedia.service.js');
  return readProspectMedia;
}

beforeEach(() => {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.writeFileSync(path.join(MEDIA_DIR, FILENAME), BYTES);
  fs.writeFileSync(NOT_A_DIR, 'archivo');
  logged = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('../config/paths.js');
  fs.chmodSync(path.join(MEDIA_DIR, FILENAME), 0o644);
});

afterAll(() => {
  fs.rmSync(ROOT, { recursive: true, force: true });
});

describe('readProspectMedia', () => {
  it('archivo presente → sus bytes', async () => {
    const readProspectMedia = await loadReadProspectMedia({ privateMediaPath: MEDIA_DIR });
    expect(await readProspectMedia({ mediaUrl: `/uploads/${FILENAME}` })).toStrictEqual(BYTES);
  });

  it('el archivo no existe (ENOENT) → null y un warn sin ruta ni nombre', async () => {
    const readProspectMedia = await loadReadProspectMedia({ privateMediaPath: MEDIA_DIR });
    expect(await readProspectMedia({ mediaUrl: '/uploads/5214771234567-1700000000000-otra.jpg' })).toBeNull();
    expect(logged.some((line) => line.includes('El archivo del prospecto ya no existe; se ignora'))).toBe(true);
    expect(logged.filter((line) => line.includes('otra.jpg') || line.includes(MEDIA_DIR))).toStrictEqual([]);
  });

  it('una parte de la ruta no es carpeta (ENOTDIR) → null, igual que "no existe" (ronda 4, efecto aceptado por WD)', async () => {
    const readProspectMedia = await loadReadProspectMedia({ privateMediaPath: NOT_A_DIR });
    expect(await readProspectMedia({ mediaUrl: `/uploads/${FILENAME}` })).toBeNull();
    expect(logged.some((line) => line.includes('El archivo del prospecto ya no existe; se ignora'))).toBe(true);
  });

  it.skipIf(process.getuid?.() === 0)('otra falla del disco (sin permiso de lectura) → sube el error', async () => {
    fs.chmodSync(path.join(MEDIA_DIR, FILENAME), 0o000);
    const readProspectMedia = await loadReadProspectMedia({ privateMediaPath: MEDIA_DIR });
    await expect(readProspectMedia({ mediaUrl: `/uploads/${FILENAME}` })).rejects.toMatchObject({ code: 'EACCES' });
  });
});
