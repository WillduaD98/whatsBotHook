// Tests puros de la detección del tipo real de un archivo por sus primeros bytes (spec-00 F4, Test 1). Sin I/O ni mocks.
// Regla: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `RIFF`(0-3) + `WEBP`(8-11); MP4/3GP `ftyp` en 4-7;
// lo demás o un buffer corto → null. Un CSV no tiene firma: es texto si no hay `0x00` en los primeros 8 KB.
import { describe, expect, it } from 'vitest';
import { detectFileKind, hasFileKind, isLikelyText } from '../utils/fileSignature.js';

/** PNG real de 1×1 px. */
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
/** WebP real de 1×1 px (lossless). */
const WEBP_1X1 = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
/** Inicio real de un JPEG/JFIF (SOI + APP0). */
const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
/** Caja `ftyp` real de un MP4 (marca isom). */
const MP4_FTYP = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2')]);
/** Caja `ftyp` real de un 3GP (marca 3gp4). */
const THREE_GP_FTYP = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x14]), Buffer.from('ftyp3gp4'), Buffer.from([0, 0, 0, 0]), Buffer.from('3gp4')]);
/** GIF real (cabecera GIF89a): dejó de aceptarse en F4. */
const GIF_HEAD = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00', 'latin1');
/** WAV: también es RIFF, pero sin `WEBP` en los bytes 8-11. */
const WAV_HEAD = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WAVEfmt ')]);
/** CSV real de créditos (UTF-8 con acentos). */
const REAL_CSV = Buffer.from('waId,nombre,monto\n5210000000000,José Pérez,1500.50\n5210000000001,Ana Núñez,800\n', 'utf8');

describe('detectFileKind · cada firma real → su tipo', () => {
  it.each([
    ['JPEG', JPEG_HEAD, 'jpeg'],
    ['PNG 1×1', PNG_1X1, 'png'],
    ['WebP 1×1', WEBP_1X1, 'webp'],
    ['MP4 (ftyp isom)', MP4_FTYP, 'mp4'],
    ['3GP (ftyp 3gp4, misma caja)', THREE_GP_FTYP, 'mp4']
  ] as const)('%s → %s', (_label, buffer, expected) => {
    expect(detectFileKind(buffer)).toBe(expected);
  });
});

describe('detectFileKind · sin firma conocida → null', () => {
  it.each([
    ['texto (aunque se haya subido como image/jpeg)', Buffer.from('hola,mundo, esto no es una imagen')],
    ['GIF', GIF_HEAD],
    ['RIFF que no es WebP (WAV)', WAV_HEAD],
    ['CSV real', REAL_CSV]
  ])('%s → null', (_label, buffer) => {
    expect(detectFileKind(buffer)).toBeNull();
  });

  it.each([
    ['vacío', Buffer.alloc(0)],
    ['JPEG cortado (FF D8)', JPEG_HEAD.subarray(0, 2)],
    ['PNG cortado (7 de 8 bytes de firma)', PNG_1X1.subarray(0, 7)],
    ['WebP cortado antes de "WEBP"', WEBP_1X1.subarray(0, 10)],
    ['MP4 cortado antes de terminar "ftyp"', MP4_FTYP.subarray(0, 7)]
  ])('buffer %s → null', (_label, buffer) => {
    expect(detectFileKind(buffer)).toBeNull();
  });
});

describe('hasFileKind · el contenido real está entre los tipos aceptados', () => {
  it('PNG contra [jpeg, png] → true; WebP contra [jpeg, png] (gancho) → false', () => {
    expect(hasFileKind(PNG_1X1, ['jpeg', 'png'])).toBe(true);
    expect(hasFileKind(WEBP_1X1, ['jpeg', 'png'])).toBe(false);
  });

  it('MP4 contra los tipos de imagen → false; texto contra cualquier lista → false', () => {
    expect(hasFileKind(MP4_FTYP, ['jpeg', 'png', 'webp'])).toBe(false);
    expect(hasFileKind(Buffer.from('hola'), ['jpeg', 'png', 'webp', 'mp4'])).toBe(false);
  });
});

describe('isLikelyText · CSV sin firma', () => {
  it('CSV real (UTF-8 con acentos) → true', () => {
    expect(isLikelyText(REAL_CSV)).toBe(true);
  });

  it('con un byte 0x00 → false (binario: PNG real, o CSV con un nulo metido)', () => {
    expect(isLikelyText(PNG_1X1)).toBe(false);
    expect(isLikelyText(Buffer.concat([REAL_CSV, Buffer.from([0x00]), REAL_CSV]))).toBe(false);
  });

  it('solo cuentan los primeros 8 KB: 0x00 en el byte 8191 → false; en el 8192 → true', () => {
    const insideWindow = Buffer.alloc(8 * 1024 + 10, 0x61);
    insideWindow[8 * 1024 - 1] = 0x00;
    const afterWindow = Buffer.alloc(8 * 1024 + 10, 0x61);
    afterWindow[8 * 1024] = 0x00;

    expect(isLikelyText(insideWindow)).toBe(false);
    expect(isLikelyText(afterWindow)).toBe(true);
  });
});
