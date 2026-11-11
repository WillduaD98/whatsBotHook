// Tests puros de la allowlist de descarga de media (spec-00 F6b, Test 1; CLAUDE.md §24 SSRF). Sin I/O ni mocks.
// Regla: solo se descarga si el ORIGEN completo (protocolo + host + puerto) está en la allowlist; el default es el
// servidor de media de WhatsApp (https://lookaside.fbsbx.com). Una URL que no parsea no pasa.
import { describe, expect, it } from 'vitest';
import { isAllowedMediaUrl, META_MEDIA_ORIGINS, readUrlHost } from '../utils/mediaHost.js';

describe('isAllowedMediaUrl · default = servidor de media de Meta', () => {
  it('https://lookaside.fbsbx.com/... → permitida', () => {
    expect(isAllowedMediaUrl('https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1&ext=2', META_MEDIA_ORIGINS)).toBe(true);
  });

  it.each([
    ['protocolo distinto', 'http://lookaside.fbsbx.com/x'],
    ['sufijo de otro dominio', 'https://lookaside.fbsbx.com.evil.com/x'],
    ['host de Meta solo en la query', 'https://evil.com/?h=lookaside.fbsbx.com'],
    ['host de Meta como usuario (userinfo)', 'https://lookaside.fbsbx.com@evil.com/x'],
    ['puerto distinto', 'https://lookaside.fbsbx.com:8443/x'],
    ['loopback', 'http://127.0.0.1/x'],
    ['metadata de la nube', 'http://169.254.169.254/latest/meta-data/'],
    ['URL inválida', 'no-es-una-url'],
    ['URL relativa', '/uploads/x.jpg'],
    ['vacía', '']
  ])('%s (%s) → rechazada', (_label, url) => {
    expect(isAllowedMediaUrl(url, META_MEDIA_ORIGINS)).toBe(false);
  });
});

describe('isAllowedMediaUrl · allowlist explícita (solo tests)', () => {
  it('un origen local explícito se permite; el mismo host con otro puerto no', () => {
    expect(isAllowedMediaUrl('http://127.0.0.1:4321/media', ['http://127.0.0.1:4321'])).toBe(true);
    expect(isAllowedMediaUrl('http://127.0.0.1:4322/media', ['http://127.0.0.1:4321'])).toBe(false);
  });

  it('allowlist vacía → nada se permite', () => {
    expect(isAllowedMediaUrl('https://lookaside.fbsbx.com/x', [])).toBe(false);
  });
});

describe('readUrlHost · lo único que se loguea de un rechazo', () => {
  it('devuelve solo host[:puerto], sin path ni query (pueden traer tokens)', () => {
    expect(readUrlHost('https://evil.com:8080/path?access_token=SECRET')).toBe('evil.com:8080');
  });

  it('URL inválida → no truena y no devuelve el texto original', () => {
    const host = readUrlHost('no-es-url-SECRET-123');
    expect(typeof host).toBe('string');
    expect(host).not.toContain('SECRET');
  });
});
