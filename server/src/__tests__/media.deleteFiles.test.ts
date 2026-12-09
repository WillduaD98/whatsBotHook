// Borrado de los archivos de una persona que se borra por inactividad (deleteMediaFiles, services/media.service.ts,
// spec-34: "se borran los archivos"). Sin mocks de fs ni de la pieza: los directorios privado y de uploads son tmp dirs
// reales. Esperados desde el spec y el inventario: se borra el archivo de cada `mediaUrl` en el directorio privado y en
// la raíz legada de uploads; uno que ya no existe no es error; nunca se toca nada fuera de esos directorios ni otros
// archivos. Entorno de prueba: setup/app.setup.ts (proyecto vitest "app").
import fs from 'fs';
import path from 'path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../config/paths.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config/paths.js')>();
  const nodeFs = await import('fs');
  const nodeOs = await import('os');
  const nodePath = await import('path');
  const fixtureRoot = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'media-delete-test-'));
  return {
    ...original,
    uploadsPath: nodePath.join(fixtureRoot, 'public/uploads'),
    privateMediaPath: nodePath.join(fixtureRoot, 'storage/private-media')
  };
});

import { privateMediaPath, uploadsPath } from '../config/paths.js';
import { deleteMediaFiles } from '../services/media.service.js';

/** Carpeta temporal que contiene los dos directorios (y un archivo fuera de ellos). */
const fixtureRoot = path.dirname(path.dirname(privateMediaPath));

/** Los archivos que hay en los dos directorios y fuera de ellos, relativos a la carpeta temporal. */
function filesOnDisk(): string[] {
  return fs.readdirSync(fixtureRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(fixtureRoot, path.join(entry.parentPath, entry.name)))
    .sort();
}

beforeEach(() => {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
  fs.mkdirSync(privateMediaPath, { recursive: true });
  fs.mkdirSync(uploadsPath, { recursive: true });
  for (const name of ['chat-ine.jpg', 'otra-persona.jpg']) fs.writeFileSync(path.join(privateMediaPath, name), 'x');
  for (const name of ['purge-fachada.jpg', 'otra-fachada.jpg']) fs.writeFileSync(path.join(uploadsPath, name), 'x');
  fs.writeFileSync(path.join(fixtureRoot, 'fuera.txt'), 'x');
});

afterAll(() => {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
});

describe('deleteMediaFiles', () => {
  it('borra los suyos en el directorio privado y en uploads; los de otras personas quedan', async () => {
    await deleteMediaFiles({ mediaUrls: ['/uploads/chat-ine.jpg', '/uploads/purge-fachada.jpg'] });
    expect(filesOnDisk()).toStrictEqual(['fuera.txt', 'public/uploads/otra-fachada.jpg', 'storage/private-media/otra-persona.jpg']);
  });

  it('un archivo que ya no existe → no es error; los demás se borran', async () => {
    await expect(deleteMediaFiles({ mediaUrls: ['/uploads/ya-no-existe.pdf', '/uploads/chat-ine.jpg'] })).resolves.toBeUndefined();
    expect(filesOnDisk()).not.toContain('storage/private-media/chat-ine.jpg');
  });

  it('una ruta que intenta salir del directorio → no toca nada fuera', async () => {
    await deleteMediaFiles({ mediaUrls: ['/uploads/../../fuera.txt', '../../../fuera.txt'] });
    expect(filesOnDisk()).toContain('fuera.txt');
  });

  it('sin archivos → no hace nada', async () => {
    const before = filesOnDisk();
    await deleteMediaFiles({ mediaUrls: [] });
    expect(filesOnDisk()).toStrictEqual(before);
  });
});
