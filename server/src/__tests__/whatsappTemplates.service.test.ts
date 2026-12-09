// Plantillas y subida de media por WhatsApp (línea base de spec-25; desde spec-34 en services/whatsappTemplates.service.ts
// y services/whatsappMediaUpload.service.ts, y los recordatorios de cobranza por `sendTemplate` con el nombre de su
// plantilla). Fijado (no cambió al partir services/whatsapp.service.ts): la URL de Graph (el número que recibió o
// PHONE_NUMBER_ID), el cuerpo exacto (nombre de la plantilla, es_MX y sus componentes), los encabezados con el token, el
// tiempo de espera, y que un error de Graph sube tal cual. spec-34 ("Partición, riesgos de payload"): las variables de
// cobranza salen recortadas y en su orden de `reminderBodyParams` (pura), y con ellas `sendTemplate` manda a Meta lo
// mismo que mandaban las 5 funciones de antes. Cambios declarados de spec-34: los envíos devuelven el id del mensaje (no
// la respuesta cruda); si Meta responde la subida sin id, `uploadImageMedia` falla (§17). Se borraron por código muerto
// aprobado los casos de consejo_semanal_v1 y uploadWhatsAppMediaImage.
// Frontera aislada: axios y config/env (valores de prueba; nunca el .env real).
// spec-25, "Tests fija": estas funciones no llaman a console.* (el describe del final).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const boundary = vi.hoisted(() => ({ axiosPost: vi.fn() }));
vi.mock('axios', () => ({ default: { post: boundary.axiosPost } }));
vi.mock('../config/env.js', () => ({
  env: { WHATSAPP_TOKEN: 'test-whatsapp-token', PHONE_NUMBER_ID: 'test-phone-number-id', GRAPH_VERSION: 'v0.0' }
}));

import { reminderBodyParams } from '../mappers/paymentReminder.mapper.js';
import { uploadImageMedia } from '../services/whatsappMediaUpload.service.js';
import { sendTemplate, sendTemplateEjemploComprobantePago } from '../services/whatsappTemplates.service.js';
import type { BodyComponentInput, TemplateBodyInput } from './helpers/appTest.types.js';

const WAID = '5215512345678';
const NORMALIZED_TO = '525512345678';
const DEFAULT_URL = 'https://graph.facebook.com/v0.0/test-phone-number-id/messages';
const SENDER_URL = 'https://graph.facebook.com/v0.0/sender-123/messages';
const JSON_CONFIG = { headers: { Authorization: 'Bearer test-whatsapp-token', 'Content-Type': 'application/json' }, timeout: 10000 };
const GRAPH_RESPONSE = { messaging_product: 'whatsapp', messages: [{ id: 'wamid.T' }] };

/** El cuerpo de una plantilla es_MX con esos componentes, hacia ese destino. */
function templateBody(input: TemplateBodyInput) {
  return { messaging_product: 'whatsapp', to: input.to, type: 'template', template: { name: input.name, language: { code: 'es_MX' }, components: input.components } };
}

/** Componente de cuerpo con esos textos. */
function bodyComponent(input: BodyComponentInput) {
  return { type: 'body', parameters: input.texts.map((text) => ({ type: 'text', text })) };
}

beforeEach(() => {
  boundary.axiosPost.mockReset();
  boundary.axiosPost.mockResolvedValue({ data: GRAPH_RESPONSE });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendTemplate · plantilla genérica', () => {
  it('número por defecto, destino normalizado, componentes del mapper; devuelve el id del mensaje', async () => {
    const result = await sendTemplate({ to: ` ${WAID} `, template: { name: 'mi_plantilla', bodyParams: ['Ana', '750'], headerText: 'Hola' } });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      DEFAULT_URL,
      templateBody({ to: NORMALIZED_TO, name: 'mi_plantilla', components: [{ type: 'header', parameters: [{ type: 'text', text: 'Hola' }] }, bodyComponent({ texts: ['Ana', '750'] })] }),
      JSON_CONFIG
    ]]);
    expect(result).toBe('wamid.T');
  });

  it('con el número del negocio que recibió → su URL', async () => {
    await sendTemplate({ to: WAID, template: { name: 'x', bodyParams: [] }, senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls[0]?.[0]).toBe(SENDER_URL);
  });
});

describe('plantilla con encabezado de video', () => {
  it('ejemplo_comprobante_pago: video del header, sin body; destino normalizado; número que recibió', async () => {
    const result = await sendTemplateEjemploComprobantePago({ to: WAID, mediaId: ' video-9 ', senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      SENDER_URL,
      templateBody({ to: NORMALIZED_TO, name: 'ejemplo_comprobante_pago', components: [{ type: 'header', parameters: [{ type: 'video', video: { id: 'video-9' } }] }] }),
      JSON_CONFIG
    ]]);
    expect(result).toBe('wamid.T');
  });
});

describe('plantillas de recordatorio de pago · variables recortadas y en orden (reminderBodyParams + sendTemplate)', () => {
  const FIELDS = { nombre: ' Ana Ruiz ', fecha: ' lunes 7 de diciembre ', monto: ' 750 ', clabe: ' 012345678901234567 ', referencia: ' REF-1 ' };

  it.each([
    ['antes', 'recordatorio_de_pago1', ['Ana Ruiz', 'lunes 7 de diciembre', '750', '012345678901234567', 'REF-1']],
    ['hoy', 'recordatorio_hoy_es_tu_pago', ['750', '012345678901234567', 'REF-1']],
    ['atraso', 'pago_atrasado', ['012345678901234567', 'REF-1']],
    ['atraso2', 'regulariza_tu_pago', ['Ana Ruiz', '012345678901234567', 'REF-1']],
    ['atrasolargo', 'pago_atrasado_cobranza', ['Ana Ruiz', '012345678901234567', 'REF-1']]
  ] as const)('%s → %s: número por defecto, destino normalizado, sus variables recortadas en orden; devuelve el id', async (kind, name, texts) => {
    const bodyParams = reminderBodyParams({ kind, fields: FIELDS });
    expect(bodyParams).toStrictEqual(texts);
    const result = await sendTemplate({ to: WAID, template: { name, bodyParams } });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[DEFAULT_URL, templateBody({ to: NORMALIZED_TO, name, components: [bodyComponent({ texts })] }), JSON_CONFIG]]);
    expect(result).toBe('wamid.T');
  });

  it('con el número que recibió → su URL', async () => {
    await sendTemplate({ to: WAID, template: { name: 'recordatorio_de_pago1', bodyParams: [] }, senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls[0]?.[0]).toBe(SENDER_URL);
  });

  it('Graph responde sin messages → devuelve undefined (sin wamid)', async () => {
    boundary.axiosPost.mockResolvedValue({ data: { messaging_product: 'whatsapp' } });
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    expect(await sendTemplate({ to: WAID, template: { name: 'pago_atrasado', bodyParams: ['0123', 'R'] } })).toBeUndefined();
  });

  it.each([
    ['sendTemplate', () => sendTemplate({ to: WAID, template: { name: 'x', bodyParams: [] } })],
    ['ejemplo_comprobante_pago', () => sendTemplateEjemploComprobantePago({ to: WAID, mediaId: 'v' })]
  ])('%s: Graph falla → el error sube tal cual', async (_name, send) => {
    boundary.axiosPost.mockRejectedValue(new Error('Graph 400'));
    await expect(send()).rejects.toThrow('Graph 400');
  });
});

describe('subir media', () => {
  it('uploadImageMedia: multipart a /media del número, con el token; devuelve lo que responde Graph', async () => {
    boundary.axiosPost.mockResolvedValue({ data: { id: 'media-77' } });
    const result = await uploadImageMedia({ buffer: Buffer.from('img'), filename: 'foto.jpg', mimeType: 'image/jpeg' });
    const [[url, body, config]] = boundary.axiosPost.mock.calls;
    expect(url).toBe('https://graph.facebook.com/v0.0/test-phone-number-id/media');
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(config).toMatchObject({ headers: { Authorization: 'Bearer test-whatsapp-token' }, timeout: 20000 });
    expect(String(config.headers['Content-Type']).startsWith('multipart/form-data; boundary=')).toBe(true);
    expect(result).toStrictEqual({ id: 'media-77' });
  });

  it('Meta responde sin id → falla (spec-34, §17: antes seguía con id undefined)', async () => {
    boundary.axiosPost.mockResolvedValue({ data: {} });
    await expect(uploadImageMedia({ buffer: Buffer.from('img'), filename: 'foto.jpg', mimeType: 'image/jpeg' })).rejects.toThrow();
  });
});

// spec-25 "Reglas" / "Tests fija": ninguna de estas funciones llama a console.*.
describe('spec-25 · sin console.*', () => {
  it.each([
    ['sendTemplate', () => sendTemplate({ to: WAID, template: { name: 'x', bodyParams: [] } })],
    ['ejemplo_comprobante_pago', () => sendTemplateEjemploComprobantePago({ to: WAID, mediaId: 'v' })],
    ['uploadImageMedia', () => uploadImageMedia({ buffer: Buffer.from('i'), filename: 'f.jpg', mimeType: 'image/jpeg' })]
  ])('%s → no llama a console.log, console.warn ni console.error', async (_name, send) => {
    boundary.axiosPost.mockResolvedValue({ data: { id: 'media-1', messages: [{ id: 'wamid.T' }] } });
    const spies = (['log', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    await send();
    expect(spies.map((spy) => spy.mock.calls)).toStrictEqual([[], [], []]);
  });
});
