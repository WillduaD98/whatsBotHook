// Tests puros de parseBroadcastInput, parseWeeklyTipBroadcastInput y buildAudienceFilter (spec-00-F1 T8c, spec-01 0c). Sin I/O ni mocks.
// El esperado sale de "Comportamiento que NO cambia" (mensajes de los 400) + "Cambios de contrato declarados"
// (#1: los 400 son BroadcastError con `code`, status 400). "Buffer inválido" se cubre por HTTP en
// broadcast.send.test.ts: un archivo de multer sin buffer no se puede construir aquí sin `as`.
import { Readable } from 'stream';
import { describe, expect, it } from 'vitest';
import { BroadcastError } from '../errors/BroadcastErrores.js';
import { buildAudienceFilter, parseBroadcastInput, parseWeeklyTipBroadcastInput } from '../mappers/broadcastInput.mapper.js';
import type { BroadcastErrorCode, BroadcastRequestBody } from '../types/broadcast.types.js';

/** Topes del contrato (MAX_BROADCAST_IMAGES, MAX_BROADCAST_IMAGE_SIZE_BYTES, largo del texto). */
const MAX_IMAGES = 10;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_LENGTH = 1500;

const VALID_BODY: BroadcastRequestBody = { confirm: 'true', audience: 'SUSCRITO', text: 'hola' };

/** Archivo como lo deja multer en memoria (forma completa de Express.Multer.File, datos ficticios). */
function multerFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  return {
    fieldname: 'images',
    originalname: 'promo.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: buffer.length,
    buffer,
    stream: Readable.from([]),
    destination: '',
    filename: '',
    path: '',
    ...overrides
  };
}

/** Corre el parseo y devuelve el BroadcastError que lanzó (falla el test si no lanzó uno). */
function captureBroadcastError(run: () => unknown): BroadcastError {
  try {
    run();
  } catch (err) {
    if (err instanceof BroadcastError) return err;
    throw err;
  }
  throw new Error('Se esperaba un BroadcastError y no se lanzó nada');
}

/** El error es un 400 con el `code` y el `message` del contrato. */
function expectBroadcast400(run: () => unknown, code: BroadcastErrorCode, message: string): void {
  const error = captureBroadcastError(run);
  expect(error.status).toBe(400);
  expect(error.code).toBe(code);
  expect(error.message).toBe(message);
}

describe('parseBroadcastInput · confirm', () => {
  it.each([true, 'true', '1'])('confirm = %j se acepta', (confirm) => {
    expect(parseBroadcastInput({ ...VALID_BODY, confirm }, []).audience).toBe('SUSCRITO');
  });

  it.each([undefined, false, 'false', '0', 'yes', 1])('confirm = %j → CONFIRM_REQUIRED', (confirm) => {
    expectBroadcast400(() => parseBroadcastInput({ ...VALID_BODY, confirm }, []), 'CONFIRM_REQUIRED', 'confirm must be true');
  });

  it('body ausente → CONFIRM_REQUIRED', () => {
    expectBroadcast400(() => parseBroadcastInput(undefined, []), 'CONFIRM_REQUIRED', 'confirm must be true');
  });
});

describe('parseBroadcastInput · audiencia', () => {
  it.each(['SUSCRITO', 'NO_SUSCRITO'])('%s se acepta tal cual', (audience) => {
    expect(parseBroadcastInput({ ...VALID_BODY, audience }, []).audience).toBe(audience);
  });

  it.each([undefined, '', 'OTRO', 'suscrito', ' SUSCRITO'])('audience = %j → INVALID_AUDIENCE', (audience) => {
    expectBroadcast400(
      () => parseBroadcastInput({ ...VALID_BODY, audience }, []),
      'INVALID_AUDIENCE',
      'audience must be SUSCRITO or NO_SUSCRITO'
    );
  });
});

describe('parseBroadcastInput · contenido', () => {
  it('sin texto ni imágenes → CONTENT_REQUIRED', () => {
    expectBroadcast400(
      () => parseBroadcastInput({ ...VALID_BODY, text: undefined }, []),
      'CONTENT_REQUIRED',
      'text or images are required'
    );
  });

  it('texto solo de espacios y sin imágenes → CONTENT_REQUIRED (el texto se recorta)', () => {
    expectBroadcast400(() => parseBroadcastInput({ ...VALID_BODY, text: '   ' }, undefined), 'CONTENT_REQUIRED', 'text or images are required');
  });

  it(`texto de ${MAX_TEXT_LENGTH} se acepta; de ${MAX_TEXT_LENGTH + 1} → TEXT_TOO_LONG`, () => {
    expect(parseBroadcastInput({ ...VALID_BODY, text: 'a'.repeat(MAX_TEXT_LENGTH) }, []).text).toHaveLength(MAX_TEXT_LENGTH);
    expectBroadcast400(
      () => parseBroadcastInput({ ...VALID_BODY, text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }, []),
      'TEXT_TOO_LONG',
      'text is too long'
    );
  });

  it('entrada válida → audiencia, texto recortado y las imágenes recibidas', () => {
    const files = [multerFile(), multerFile({ originalname: 'b.png' })];
    const input = parseBroadcastInput({ ...VALID_BODY, text: '  hola  ' }, files);
    expect(input.audience).toBe('SUSCRITO');
    expect(input.text).toBe('hola');
    expect(input.files.map((file) => file.originalname)).toEqual(['promo.png', 'b.png']);
  });

  it('solo imágenes (sin texto) se acepta con text vacío', () => {
    const input = parseBroadcastInput({ ...VALID_BODY, text: undefined }, [multerFile()]);
    expect(input.text).toBe('');
    expect(input.files).toHaveLength(1);
  });
});

describe('parseBroadcastInput · imágenes', () => {
  it(`${MAX_IMAGES} imágenes se aceptan; ${MAX_IMAGES + 1} → TOO_MANY_IMAGES`, () => {
    expect(parseBroadcastInput(VALID_BODY, Array.from({ length: MAX_IMAGES }, () => multerFile())).files).toHaveLength(MAX_IMAGES);
    expectBroadcast400(
      () => parseBroadcastInput(VALID_BODY, Array.from({ length: MAX_IMAGES + 1 }, () => multerFile())),
      'TOO_MANY_IMAGES',
      'too many images'
    );
  });

  it.each(['application/pdf', 'text/html', ''])('MIME %j → INVALID_IMAGE_TYPE', (mimetype) => {
    expectBroadcast400(
      () => parseBroadcastInput(VALID_BODY, [multerFile({ mimetype })]),
      'INVALID_IMAGE_TYPE',
      'only images are allowed'
    );
  });

  it(`imagen de ${MAX_IMAGE_BYTES} bytes se acepta; de ${MAX_IMAGE_BYTES + 1} → IMAGE_TOO_LARGE`, () => {
    expect(parseBroadcastInput(VALID_BODY, [multerFile({ size: MAX_IMAGE_BYTES })]).files).toHaveLength(1);
    expectBroadcast400(
      () => parseBroadcastInput(VALID_BODY, [multerFile({ size: MAX_IMAGE_BYTES + 1 })]),
      'IMAGE_TOO_LARGE',
      'image too large'
    );
  });
});

// parseWeeklyTipBroadcastInput (spec-01 0c Parte A): reglas y mensajes iguales a los de broadcastWeeklyTip en HEAD
// (sin archivo → "headerImage is required"; MIME; tamaño; audiencia con trim + mayúsculas), ahora con `code`.
// "Archivo sin buffer" se cubre por HTTP en broadcast.weeklyTip.test.ts (aquí no se arma sin `as`).
describe('parseWeeklyTipBroadcastInput', () => {
  const headerImage = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
    multerFile({ fieldname: 'headerImage', ...overrides });

  it('sin archivo → HEADER_IMAGE_REQUIRED "headerImage is required"', () => {
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience: 'SUSCRITO' }, undefined),
      'HEADER_IMAGE_REQUIRED',
      'headerImage is required'
    );
  });

  it.each(['application/pdf', 'text/html', ''])('MIME %j → INVALID_IMAGE_TYPE', (mimetype) => {
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience: 'SUSCRITO' }, headerImage({ mimetype })),
      'INVALID_IMAGE_TYPE',
      'only images are allowed'
    );
  });

  it(`imagen de ${MAX_IMAGE_BYTES} bytes se acepta; de ${MAX_IMAGE_BYTES + 1} → IMAGE_TOO_LARGE`, () => {
    expect(parseWeeklyTipBroadcastInput({ audience: 'SUSCRITO' }, headerImage({ size: MAX_IMAGE_BYTES })).audience).toBe('SUSCRITO');
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience: 'SUSCRITO' }, headerImage({ size: MAX_IMAGE_BYTES + 1 })),
      'IMAGE_TOO_LARGE',
      'image too large'
    );
  });

  it.each([
    ['SUSCRITO', 'SUSCRITO'],
    [' suscrito ', 'SUSCRITO'],
    ['no_suscrito', 'NO_SUSCRITO'],
    ['NO_SUSCRITO', 'NO_SUSCRITO']
  ] as const)('audience %j → %s (trim + mayúsculas)', (audience, expected) => {
    expect(parseWeeklyTipBroadcastInput({ audience }, headerImage()).audience).toBe(expected);
  });

  it.each([undefined, '', 'OTRO', 'SUS CRITO'])('audience %j → INVALID_AUDIENCE', (audience) => {
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience }, headerImage()),
      'INVALID_AUDIENCE',
      'audience must be SUSCRITO or NO_SUSCRITO'
    );
  });

  it('devuelve el mismo archivo recibido', () => {
    const file = headerImage();
    expect(parseWeeklyTipBroadcastInput({ audience: 'SUSCRITO' }, file).file).toBe(file);
  });

  it('orden de las reglas: archivo → MIME → tamaño → audiencia', () => {
    expectBroadcast400(() => parseWeeklyTipBroadcastInput({ audience: 'OTRO' }, undefined), 'HEADER_IMAGE_REQUIRED', 'headerImage is required');
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience: 'OTRO' }, headerImage({ mimetype: 'application/pdf', size: MAX_IMAGE_BYTES + 1 })),
      'INVALID_IMAGE_TYPE',
      'only images are allowed'
    );
    expectBroadcast400(
      () => parseWeeklyTipBroadcastInput({ audience: 'OTRO' }, headerImage({ size: MAX_IMAGE_BYTES + 1 })),
      'IMAGE_TOO_LARGE',
      'image too large'
    );
  });
});

describe('buildAudienceFilter', () => {
  it("SUSCRITO → { subscriptionStatus: 'SUSCRITO' }", () => {
    expect(buildAudienceFilter('SUSCRITO')).toEqual({ subscriptionStatus: 'SUSCRITO' });
  });

  it("NO_SUSCRITO → { subscriptionStatus: { $ne: 'SUSCRITO' } }", () => {
    expect(buildAudienceFilter('NO_SUSCRITO')).toEqual({ subscriptionStatus: { $ne: 'SUSCRITO' } });
  });
});
