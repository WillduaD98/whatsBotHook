// Dónde viven los archivos (spec-61, config/paths.ts) y las carpetas al arrancar (services/mediaFolders.service.ts),
// proyecto "app" (env de prueba y dotenv neutralizado). Esperados del spec ("WD APRUEBA" y "Bordes de Tests" 5 y 8):
// - con MEDIA_ROOT, la media privada y uploads caen dentro de él (MEDIA_ROOT/private-media y MEDIA_ROOT/uploads); la
//   copia del repo (respaldo del marketing) sigue en server/public/uploads;
// - sin MEDIA_ROOT, todo como hoy (server/storage/private-media y server/public/uploads, la misma que la del repo);
// - al arrancar se crean la carpeta privada y las 4 subcarpetas públicas, sin tocar lo que ya existe; si el disco no
//   deja crearlas, el arranque falla.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serverRoot } from '../config/roots.js';
import { ensureMediaFolders } from '../services/mediaFolders.service.js';

const SUBDIRS = ['broadcast', 'template', 'weekly-tip', 'piloto'] as const;

/** Un disco vacío de prueba (carpeta temporal real). */
function emptyDisk(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'media-root-')));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('config/paths', () => {
  it('con MEDIA_ROOT → privada y uploads dentro del disco; la copia del repo sigue en server/public/uploads', async () => {
    const disk = emptyDisk();
    vi.stubEnv('MEDIA_ROOT', disk);
    const paths = await import('../config/paths.js');
    expect([paths.privateMediaPath, paths.uploadsPath, paths.repoUploadsPath]).toStrictEqual([
      `${disk}/private-media`, `${disk}/uploads`, `${serverRoot}/public/uploads`
    ]);
  });

  it('sin MEDIA_ROOT → las carpetas de siempre; uploads y la copia del repo son la misma', async () => {
    vi.stubEnv('MEDIA_ROOT', undefined);
    const paths = await import('../config/paths.js');
    expect([paths.privateMediaPath, paths.uploadsPath, paths.repoUploadsPath]).toStrictEqual([
      `${serverRoot}/storage/private-media`, `${serverRoot}/public/uploads`, `${serverRoot}/public/uploads`
    ]);
  });
});

describe('ensureMediaFolders · el disco vacío al arrancar', () => {
  it('crea la carpeta privada y las 4 subcarpetas públicas; una segunda vez no falla ni borra lo que hay', async () => {
    const disk = emptyDisk();
    const input = { privateMediaPath: `${disk}/private-media`, uploadsPath: `${disk}/uploads`, publicSubdirs: SUBDIRS };
    await ensureMediaFolders(input);
    fs.writeFileSync(`${disk}/uploads/piloto/ya-estaba.png`, 'x');
    await ensureMediaFolders(input);
    expect([fs.readdirSync(disk).sort(), fs.readdirSync(`${disk}/uploads`).sort(), fs.readdirSync(`${disk}/uploads/piloto`)]).toStrictEqual([
      ['private-media', 'uploads'], ['broadcast', 'piloto', 'template', 'weekly-tip'], ['ya-estaba.png']
    ]);
  });

  it('el disco no deja crearlas (en su lugar hay un archivo) → falla (el server no arranca)', async () => {
    const disk = emptyDisk();
    fs.writeFileSync(`${disk}/uploads`, 'no es carpeta');
    await expect(ensureMediaFolders({ privateMediaPath: `${disk}/private-media`, uploadsPath: `${disk}/uploads`, publicSubdirs: SUBDIRS })).rejects.toThrow();
  });
});
