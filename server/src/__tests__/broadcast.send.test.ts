// Tests de caracterización de POST /api/broadcast/send (spec-00-F1 T8a), parte 1 de 2: CONTRATO de entrada y
// salida (400, límites aceptados, filtro por audiencia, forma del 200). La parte 2 (subida, envío por destinatario,
// disco) está en broadcast.send.delivery.test.ts (partido en spec-01 0c R34, sin cambiar ningún esperado).
// El esperado sale de la lista "Comportamiento que NO cambia" del spec. Por HTTP real (fetch + multipart real +
// multer real) contra el sendBroadcast real. Se aíslan solo: whatsapp.service (Meta), Conversation.find y
// saveOutgoingMessage (colaboradores de BD). Arnés compartido en helpers/broadcastHarness.ts.
// Cambios de contrato declarados (spec): los 400 podrán traer `code` (no se exige su ausencia) y los 500
// cambian de texto (solo se checa status + que no se filtren internals).
import { describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse. Valores de prueba ANTES de cualquier import y dotenv
// neutralizado para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/broadcast-send-test';
  process.env.JWT_SECRET = 'test-jwt-secret-broadcast';
});

vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

vi.mock('../models/Conversation.js', async () => {
  const { fakeConversationFind } = await import('./helpers/broadcastMocks.js');
  return { Conversation: { find: fakeConversationFind } };
});

vi.mock('../services/whatsapp.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/whatsapp.service.js')>()),
  sendText: vi.fn(),
  sendImage: vi.fn(),
  uploadImageMedia: vi.fn()
}));

vi.mock('../services/context.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/context.service.js')>()),
  saveOutgoingMessage: vi.fn()
}));

// Las imágenes de broadcast se guardan en resolveUploadsPath("broadcast") (T8b) → tmp dir.
vi.mock('../config/paths.js', async (importOriginal) => {
  const { withTmpUploads } = await import('./helpers/broadcastMocks.js');
  return withTmpUploads(await importOriginal<typeof import('../config/paths.js')>(), 'broadcast-send-test-');
});

import { fakeDb } from './helpers/broadcastMocks.js';
import {
  expectRejected,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  MAX_RECIPIENTS,
  parseJson,
  png,
  postForm,
  postJson,
  ROUTE_DISK_STORAGE,
  ROUTE_PERMISSIVE,
  ROUTE_PROD,
  useBroadcastHarness
} from './helpers/broadcastHarness.js';
import type { TestImage } from './helpers/broadcastTest.types.js';

useBroadcastHarness();

describe('POST /api/broadcast/send · 400 del contrato (antes de subir o enviar nada)', () => {
  it('confirm ausente → 400 "confirm must be true"', async () => {
    expectRejected(await postJson({ audience: 'SUSCRITO', text: 'hola' }), 'confirm must be true');
  });

  it.each([false, 'false', '0', 'yes', 1])('confirm = %j → 400 "confirm must be true"', async (confirm) => {
    expectRejected(await postJson({ confirm, audience: 'SUSCRITO', text: 'hola' }), 'confirm must be true');
  });

  it.each([undefined, '', 'OTRO', 'suscrito'])('audience = %j → 400', async (audience) => {
    expectRejected(await postJson({ confirm: true, audience, text: 'hola' }), 'audience must be SUSCRITO or NO_SUSCRITO');
  });

  it('sin texto ni imágenes → 400 "text or images are required"', async () => {
    expectRejected(await postJson({ confirm: true, audience: 'SUSCRITO' }), 'text or images are required');
  });

  it('texto de 1501 caracteres → 400 "text is too long"', async () => {
    expectRejected(await postJson({ confirm: true, audience: 'SUSCRITO', text: 'a'.repeat(1501) }), 'text is too long');
  });

  it(`más de ${MAX_IMAGES} imágenes → 400 "too many images"`, async () => {
    const images = Array.from({ length: MAX_IMAGES + 1 }, (_, i) => png(`img-${i}.png`));
    const response = await postForm(ROUTE_PERMISSIVE, { confirm: 'true', audience: 'SUSCRITO' }, images);
    expectRejected(response, 'too many images');
  });

  it('MIME que no es image/* → 400 "only images are allowed"', async () => {
    const pdf: TestImage = { name: 'doc.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4') };
    const response = await postForm(ROUTE_PERMISSIVE, { confirm: 'true', audience: 'SUSCRITO' }, [pdf]);
    expectRejected(response, 'only images are allowed');
  });

  it('archivo sin buffer en memoria → 400 "invalid image payload"', async () => {
    const response = await postForm(ROUTE_DISK_STORAGE, { confirm: 'true', audience: 'SUSCRITO' }, [png('a.png')]);
    expectRejected(response, 'invalid image payload');
  });

  it(`imagen de ${MAX_IMAGE_BYTES} + 1 bytes → 400 "image too large"`, async () => {
    const big: TestImage = { name: 'big.png', type: 'image/png', bytes: Buffer.alloc(MAX_IMAGE_BYTES + 1) };
    const response = await postForm(ROUTE_PERMISSIVE, { confirm: 'true', audience: 'SUSCRITO' }, [big]);
    expectRejected(response, 'image too large');
  });

  it(`más de ${MAX_RECIPIENTS} destinatarios → 400 "too many recipients" sin subir imágenes ni enviar`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_RECIPIENTS + 1 }, (_, i) => ({ waId: `52100${i}` }));
    const response = await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png')]);
    expectRejected(response, 'too many recipients');
  });
});

describe('POST /api/broadcast/send · límites aceptados', () => {
  it.each([true, 'true', '1'])('confirm = %j se acepta', async (confirm) => {
    const response = await postJson({ confirm, audience: 'SUSCRITO', text: 'hola' });
    expect(response.status).toBe(200);
  });

  it('texto de exactamente 1500 caracteres se acepta', async () => {
    const response = await postJson({ confirm: true, audience: 'SUSCRITO', text: 'a'.repeat(1500) });
    expect(response.status).toBe(200);
  });

  it(`exactamente ${MAX_RECIPIENTS} destinatarios se acepta`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_RECIPIENTS }, (_, i) => ({ waId: `52100${i}` }));
    const response = await postJson({ confirm: true, audience: 'SUSCRITO', text: 'hola' });
    expect(response.status).toBe(200);
    expect(parseJson(response.text).sent).toBe(MAX_RECIPIENTS);
  });
});

describe('POST /api/broadcast/send · filtro por audiencia', () => {
  it("SUSCRITO → subscriptionStatus: 'SUSCRITO'", async () => {
    await postJson({ confirm: true, audience: 'SUSCRITO', text: 'hola' });
    expect(fakeDb.filters).toEqual([{ subscriptionStatus: 'SUSCRITO' }]);
  });

  it("NO_SUSCRITO → subscriptionStatus != 'SUSCRITO'", async () => {
    await postJson({ confirm: true, audience: 'NO_SUSCRITO', text: 'hola' });
    expect(fakeDb.filters).toEqual([{ subscriptionStatus: { $ne: 'SUSCRITO' } }]);
  });
});

describe('POST /api/broadcast/send · forma del 200', () => {
  it('200 con exactamente { audience, recipients, sent, failed, failures }', async () => {
    const response = await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png')]);
    expect(response.status).toBe(200);
    expect(parseJson(response.text)).toEqual({ audience: 'SUSCRITO', recipients: 2, sent: 2, failed: 0, failures: [] });
  });
});
