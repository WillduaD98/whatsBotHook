// Tests de caracterización de POST /api/broadcast/send (spec-00-F1 T8a/T8c), parte 2 de 2: ENVÍO (subida única
// de imágenes, orden y registro por destinatario, aislamiento de fallos, tope de failures) y DISCO (T8c). La parte 1
// (contrato de entrada/salida) está en broadcast.send.test.ts (partido en spec-01 0c R34, sin cambiar esperados).
// Por HTTP real contra el sendBroadcast real; se aíslan solo whatsapp.service, Conversation.find y
// saveOutgoingMessage. Disco: config/paths → tmp dir real; cwd → OTRO tmp dir (señuelo) para probar que la imagen
// ya no cae en process.cwd() (T8c). Nunca se escribe en dirs del repo. Arnés en helpers/broadcastHarness.ts.
import fs from 'fs';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse. Valores de prueba ANTES de cualquier import y dotenv
// neutralizado para que el test jamás cargue el .env real (CLAUDE.md §14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/broadcast-delivery-test';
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
  return withTmpUploads(await importOriginal<typeof import('../config/paths.js')>(), 'broadcast-delivery-test-');
});

import { resolveUploadsPath } from '../config/paths.js';
import { fakeDb } from './helpers/broadcastMocks.js';
import {
  expectSafe500,
  harness,
  INTERNAL_DETAIL,
  MAX_FAILURES_LISTED,
  parseJson,
  png,
  PNG_BYTES,
  postForm,
  postJson,
  recipientsOf,
  ROUTE_PROD,
  saveOutgoingMessageMock,
  sendImageMock,
  sendTextMock,
  uploadImageMediaMock,
  useBroadcastHarness
} from './helpers/broadcastHarness.js';

useBroadcastHarness();

describe('POST /api/broadcast/send · subida de imágenes', () => {
  it('cada imagen se sube a WhatsApp UNA vez, no por destinatario', async () => {
    fakeDb.recipients = recipientsOf('5210000000001', '5210000000002', '5210000000003');
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO' }, [png('a.png'), png('b.png')]);
    expect(uploadImageMediaMock).toHaveBeenCalledTimes(2);
    expect(sendImageMock).toHaveBeenCalledTimes(6);
  });

  it.each([
    ['respuesta sin id', () => uploadImageMediaMock.mockResolvedValueOnce({ id: '' })],
    ['excepción de Meta', () => uploadImageMediaMock.mockRejectedValueOnce(new Error(INTERNAL_DETAIL))]
  ])('subida falla (%s) → 500 sin internals y ningún mensaje enviado', async (_label, makeUploadFail) => {
    makeUploadFail();
    expectSafe500(await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png')]));
    expect(sendTextMock).not.toHaveBeenCalled();
    expect(sendImageMock).not.toHaveBeenCalled();
    expect(saveOutgoingMessageMock).not.toHaveBeenCalled();
  });

  it('si falla la SEGUNDA subida, tampoco se manda ningún mensaje', async () => {
    uploadImageMediaMock.mockResolvedValueOnce({ id: 'media-ok' }).mockRejectedValueOnce(new Error(INTERNAL_DETAIL));
    expectSafe500(await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png'), png('b.png')]));
    expect(sendTextMock).not.toHaveBeenCalled();
    expect(sendImageMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/broadcast/send · envío por destinatario', () => {
  it('a cada destinatario: primero el texto, luego cada imagen en orden', async () => {
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png'), png('b.png')]);
    for (const { waId } of recipientsOf('5210000000001', '5210000000002')) {
      const own = harness.sendLog.filter((event) => event.waId === waId).map((event) => event.mediaId ?? event.kind);
      expect(own).toEqual(['text', 'media-1', 'media-2']);
    }
  });

  it('registra cada envío con saveOutgoingMessage (texto e imagen con mediaUrl /uploads/broadcast/<archivo> + mimeType)', async () => {
    fakeDb.recipients = recipientsOf('5210000000001');
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO', text: 'hola' }, [png('a.png')]);
    expect(saveOutgoingMessageMock).toHaveBeenCalledTimes(2);
    expect(saveOutgoingMessageMock).toHaveBeenNthCalledWith(1, expect.objectContaining({
      waId: '5210000000001', text: 'hola', type: 'text', messageId: 'wamid-text-5210000000001'
    }));
    expect(saveOutgoingMessageMock).toHaveBeenNthCalledWith(2, expect.objectContaining({
      waId: '5210000000001',
      type: 'image',
      mediaUrl: expect.stringMatching(/^\/uploads\/broadcast\/[^/]+$/),
      mimeType: 'image/png',
      messageId: 'wamid-image-5210000000001-media-1'
    }));
  });

  it('solo texto → no sube ni manda imágenes', async () => {
    await postJson({ confirm: true, audience: 'SUSCRITO', text: 'hola' });
    expect(uploadImageMediaMock).not.toHaveBeenCalled();
    expect(sendImageMock).not.toHaveBeenCalled();
    expect(sendTextMock).toHaveBeenCalledTimes(2);
  });

  it('solo imágenes → no manda texto', async () => {
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO' }, [png('a.png')]);
    expect(sendTextMock).not.toHaveBeenCalled();
    expect(sendImageMock).toHaveBeenCalledTimes(2);
  });

  it('un destinatario que falla no detiene a los demás: failed +1 y su waId en failures', async () => {
    fakeDb.recipients = recipientsOf('5210000000001', '5210000000002', '5210000000003');
    sendTextMock.mockImplementation(async (waId: string) => {
      if (waId === '5210000000002') throw new Error(INTERNAL_DETAIL);
      return { messages: [{ id: `wamid-text-${waId}` }] };
    });
    const response = await postJson({ confirm: true, audience: 'SUSCRITO', text: 'hola' });
    expect(parseJson(response.text)).toEqual({
      audience: 'SUSCRITO', recipients: 3, sent: 2, failed: 1, failures: ['5210000000002']
    });
  });

  it(`failures se corta en ${MAX_FAILURES_LISTED} aunque fallen más`, async () => {
    fakeDb.recipients = Array.from({ length: MAX_FAILURES_LISTED + 10 }, (_, i) => ({ waId: `52100${i}` }));
    sendTextMock.mockRejectedValue(new Error(INTERNAL_DETAIL));
    const body = parseJson((await postJson({ confirm: true, audience: 'SUSCRITO', text: 'hola' })).text);
    expect(body.failed).toBe(MAX_FAILURES_LISTED + 10);
    expect(body.sent).toBe(0);
    expect(Array.isArray(body.failures) && body.failures.length).toBe(MAX_FAILURES_LISTED);
  });

  it('destinatario sin waId se salta: no cuenta como sent ni failed', async () => {
    fakeDb.recipients = [{ waId: '5210000000001' }, { waId: '' }, {}];
    const body = parseJson((await postJson({ confirm: true, audience: 'NO_SUSCRITO', text: 'hola' })).text);
    expect(sendTextMock).toHaveBeenCalledTimes(1);
    expect(body).toEqual({ audience: 'NO_SUSCRITO', recipients: 3, sent: 1, failed: 0, failures: [] });
  });
});

describe('POST /api/broadcast/send · disco (T8c)', () => {
  it('la imagen cae en resolveUploadsPath("broadcast") con sus bytes, y el mediaUrl registrado apunta a ese archivo', async () => {
    fakeDb.recipients = recipientsOf('5210000000001');
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO' }, [png('promo.png')]);

    const imageCall = saveOutgoingMessageMock.mock.calls.find(([params]) => params.type === 'image');
    const mediaUrl = imageCall?.[0].mediaUrl ?? '';
    const filename = mediaUrl.replace(/^\/uploads\/broadcast\//, '');
    expect(filename).not.toBe('');
    expect(fs.readFileSync(path.join(resolveUploadsPath('broadcast'), filename)).equals(PNG_BYTES)).toBe(true);
  });

  it('nada se escribe bajo process.cwd()/public/uploads (altUploadsPath eliminado)', async () => {
    await postForm(ROUTE_PROD, { confirm: 'true', audience: 'SUSCRITO' }, [png('promo.png')]);
    expect(fs.existsSync(path.join(harness.decoyCwd, 'public/uploads'))).toBe(false);
  });
});
