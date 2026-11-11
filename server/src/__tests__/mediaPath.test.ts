// Tests de utils/mediaPath.ts (spec-00-F1 T1): la regla es "solo se sirve un nombre plano que,
// resuelto, queda DENTRO del directorio permitido". Funciones puras: sin mocks.
import path from 'path';
import { describe, it, expect } from 'vitest';
import { buildUploadsMediaUrl, isSafeMediaFilename, resolveMediaFilePath } from '../utils/mediaPath';

const BASE_DIR = path.resolve('/srv/app/public/uploads');

/** Nombre con la forma que genera downloadMedia: `<waId>-<timestamp>-<mediaId>.<ext>` (datos ficticios). */
const GENERATED_NAME = '5210000000000-1700000000000-1234567890.jpeg';

describe('isSafeMediaFilename', () => {
  it.each([
    GENERATED_NAME,
    'comprobante.pdf',
    'audio_nota-01.ogg',
    'a'
  ])('acepta el nombre plano "%s"', (filename) => {
    expect(isSafeMediaFilename(filename)).toBe(true);
  });

  it('acepta un nombre de exactamente 200 caracteres (el tope)', () => {
    expect(isSafeMediaFilename('a'.repeat(200))).toBe(true);
  });

  it('rechaza un nombre de 201 caracteres (pasa el tope)', () => {
    expect(isSafeMediaFilename('a'.repeat(201))).toBe(false);
  });

  it.each([
    ['vacío', ''],
    ['traversal con /', '../server/.env'],
    ['traversal con \\', '..\\server\\.env'],
    ['separador de ruta', 'broadcast/foto.png'],
    ['ruta absoluta', '/etc/passwd'],
    ['traversal url-encoded', '..%2F..%2Fpackage.json'],
    ['puntos url-encoded', '%2e%2e'],
    ['".." en medio del nombre', 'foto..jpeg'],
    ['solo ".."', '..'],
    ['oculto (empieza con .)', '.gitkeep'],
    ['solo "."', '.'],
    ['espacio', 'foto 1.jpeg'],
    ['byte nulo', 'foto.jpeg\u0000.png']
  ])('rechaza %s', (_caso, filename) => {
    expect(isSafeMediaFilename(filename)).toBe(false);
  });
});

describe('resolveMediaFilePath', () => {
  it('un nombre válido resuelve a <baseDir>/<nombre>', () => {
    expect(resolveMediaFilePath(BASE_DIR, GENERATED_NAME)).toBe(path.join(BASE_DIR, GENERATED_NAME));
  });

  it('normaliza un baseDir con segmentos ".." antes de resolver', () => {
    const messyBase = path.join(BASE_DIR, 'broadcast', '..');
    expect(resolveMediaFilePath(messyBase, GENERATED_NAME)).toBe(path.join(BASE_DIR, GENERATED_NAME));
  });

  it.each([
    '',
    '..',
    '../../etc/passwd',
    '/etc/passwd',
    '..%2Fpackage.json',
    '.env'
  ])('devuelve null para "%s" (no puede salir del directorio ni apuntar a él mismo)', (filename) => {
    expect(resolveMediaFilePath(BASE_DIR, filename)).toBeNull();
  });
});

describe('buildUploadsMediaUrl', () => {
  it('arma el mediaUrl con el que la BD registra los archivos de la raíz de uploads', () => {
    expect(buildUploadsMediaUrl(GENERATED_NAME)).toBe(`/uploads/${GENERATED_NAME}`);
  });
});
