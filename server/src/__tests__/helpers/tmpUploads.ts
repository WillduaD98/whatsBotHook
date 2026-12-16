// `config/paths` apuntando a un tmp dir real para los tests que guardan archivos en uploads: nunca se escribe en
// directorios del repo. Nació con los tests de broadcast (spec-00-F1 T8c, borrados en spec-08); hoy lo usan los tests
// del panel (proyecto "clientes"). NO importa código de la app.
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { TmpUploadsInput, TmpUploadsPaths, TmpUploadsPrefixInput, TmpUploadsSubdirInput } from './tmpUploads.types.js';

/** Crea un tmp dir nuevo y devuelve `uploadsPath` (`<tmp>/public/uploads`) y `resolveUploadsPath` dentro de él. */
export function tmpUploadsPaths(input: TmpUploadsPrefixInput): TmpUploadsPaths {
  const fixtureRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), input.prefix)));
  const tmpUploads = path.join(fixtureRoot, 'public/uploads');
  return {
    uploadsPath: tmpUploads,
    resolveUploadsPath: (subdirInput: TmpUploadsSubdirInput) => path.join(tmpUploads, subdirInput.subdir)
  };
}

/** `config/paths` real (de `importOriginal()`) con sus dos rutas de uploads dentro de un tmp dir nuevo. */
export function withTmpUploads<T extends object>(input: TmpUploadsInput<T>): T & TmpUploadsPaths {
  return { ...input.original, ...tmpUploadsPaths({ prefix: input.prefix }) };
}
