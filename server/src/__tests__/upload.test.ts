// Tests puros de utils/upload.ts (spec-09): el nombre en disco de un archivo subido desde el panel es
// `<timestamp>-<aleatorio>-<base>.<ext>`; la base sale del nombre original saneado y se recorta a 80 caracteres (valor
// LITERAL de hoy, CLAUDE.md §4); la extensión sale del MIME.
import { describe, expect, it } from 'vitest';
import { makeUploadFilename } from '../utils/upload.js';

describe('makeUploadFilename · largo de la base (80)', () => {
  it('un nombre original de 100 letras → base de 80', () => {
    const filename = makeUploadFilename({ originalName: `${'A'.repeat(100)}.mp4`, mimeType: 'video/mp4', fallbackBase: 'video' });
    expect(filename.split('-').at(-1)).toBe(`${'a'.repeat(80)}.mp4`);
  });

  it('un nombre original de 80 letras → base completa', () => {
    const filename = makeUploadFilename({ originalName: 'b'.repeat(80), mimeType: 'image/png', fallbackBase: 'imagen' });
    expect(filename.split('-').at(-1)).toBe(`${'b'.repeat(80)}.png`);
  });
});
