// Tests de mappers/mediaContent.mapper.ts (spec-00-F1 T1): solo los tipos que el panel muestra sin
// riesgo de ejecutar script se sirven `inline`; lo demás (incl. HTML/SVG) se fuerza a descarga binaria.
import { describe, it, expect } from 'vitest';
import { toMediaContentHeaders } from '../mappers/mediaContent.mapper';
import type { MediaContentHeaders } from '../types/media.types';

const FORCED_DOWNLOAD: MediaContentHeaders = { contentType: 'application/octet-stream', contentDisposition: 'attachment' };

describe('toMediaContentHeaders', () => {
  it.each([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/aac',
    'audio/amr',
    'video/mp4',
    'video/3gpp'
  ])('sirve inline el tipo permitido %s, con ese mismo Content-Type', (mimeType) => {
    expect(toMediaContentHeaders(mimeType)).toEqual({ contentType: mimeType, contentDisposition: 'inline' });
  });

  it('quita parámetros: "audio/ogg; codecs=opus" (notas de voz de WhatsApp) → audio/ogg inline', () => {
    expect(toMediaContentHeaders('audio/ogg; codecs=opus')).toEqual({ contentType: 'audio/ogg', contentDisposition: 'inline' });
  });

  it('normaliza mayúsculas y espacios: " IMAGE/JPEG " → image/jpeg inline', () => {
    expect(toMediaContentHeaders(' IMAGE/JPEG ')).toEqual({ contentType: 'image/jpeg', contentDisposition: 'inline' });
  });

  it.each([
    ['sin mimeType guardado (campo ausente)', undefined],
    ['mimeType null (Mongoose lo tipa string | null | undefined)', null],
    ['mimeType vacío', ''],
    ['HTML (ejecutaría script en el origen del panel)', 'text/html'],
    ['HTML con charset', 'text/html; charset=utf-8'],
    ['SVG (puede llevar <script>)', 'image/svg+xml'],
    ['JavaScript', 'application/javascript'],
    ['XML', 'application/xml'],
    ['texto plano', 'text/plain'],
    ['tipo desconocido', 'application/x-msdownload']
  ])('fuerza descarga binaria: %s', (_caso, mimeType) => {
    expect(toMediaContentHeaders(mimeType)).toEqual(FORCED_DOWNLOAD);
  });
});
