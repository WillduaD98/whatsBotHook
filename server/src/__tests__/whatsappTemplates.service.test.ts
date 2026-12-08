// Línea base de spec-25 (quitar los console.* que filtran datos): lo que hacen HOY las funciones de plantillas y de
// subir media de services/whatsapp.service.ts, que no debe cambiar al borrar sus logs ("Reglas": el diff solo borra; no
// cambia respuestas ni lo que se manda). Fijado como está hoy: la URL de Graph (el número que recibió o PHONE_NUMBER_ID),
// el cuerpo exacto (nombre de la plantilla, es_MX y sus componentes), los encabezados con el token y el tiempo de
// espera, lo que devuelven (la respuesta de Graph, o el mediaId al subir) y que un error de Graph sube tal cual.
// Frontera aislada: axios y config/env (valores de prueba; nunca el .env real).
// spec-25, "Tests fija": después del cambio, estas funciones no llaman a console.* (el describe del final, que se
// activa con el IMPL LISTO).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const boundary = vi.hoisted(() => ({ axiosPost: vi.fn(), axiosGet: vi.fn() }));
vi.mock('axios', () => ({ default: { post: boundary.axiosPost, get: boundary.axiosGet } }));
vi.mock('../config/env.js', () => ({
  env: { WHATSAPP_TOKEN: 'test-whatsapp-token', PHONE_NUMBER_ID: 'test-phone-number-id', GRAPH_VERSION: 'v0.0' }
}));

import {
  sendTemplate,
  sendTemplateConsejoSemanal,
  sendTemplateEjemploComprobantePago,
  sendTemplatePagoAtrasado,
  sendTemplatePagoAtrasadoCobranza,
  sendTemplateRecordatorioPago,
  sendTemplateRecordatorioPagoHoy,
  sendTemplateRegularizaTuPago,
  uploadImageMedia,
  uploadWhatsAppMediaImage
} from '../services/whatsapp.service.js';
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
  boundary.axiosGet.mockReset();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendTemplate · plantilla genérica', () => {
  it('número por defecto, destino normalizado, componentes del mapper; devuelve la respuesta de Graph', async () => {
    const result = await sendTemplate(` ${WAID} `, { name: 'mi_plantilla', bodyParams: ['Ana', '750'], headerText: 'Hola' });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      DEFAULT_URL,
      templateBody({ to: NORMALIZED_TO, name: 'mi_plantilla', components: [{ type: 'header', parameters: [{ type: 'text', text: 'Hola' }] }, bodyComponent({ texts: ['Ana', '750'] })] }),
      JSON_CONFIG
    ]]);
    expect(result).toStrictEqual(GRAPH_RESPONSE);
  });

  it('con el número del negocio que recibió → su URL', async () => {
    await sendTemplate(WAID, { name: 'x', bodyParams: [] }, { senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls[0]?.[0]).toBe(SENDER_URL);
  });
});

describe('plantillas con encabezado de media', () => {
  it('consejo_semanal_v1: imagen del header; el destino va SIN normalizar (solo recortado)', async () => {
    const result = await sendTemplateConsejoSemanal(` ${WAID} `, ' media-1 ');
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      DEFAULT_URL,
      templateBody({ to: WAID, name: 'consejo_semanal_v1', components: [{ type: 'header', parameters: [{ type: 'image', image: { id: 'media-1' } }] }] }),
      JSON_CONFIG
    ]]);
    expect(result).toStrictEqual(GRAPH_RESPONSE);
  });

  it('ejemplo_comprobante_pago: video del header, sin body; destino normalizado; número que recibió', async () => {
    const result = await sendTemplateEjemploComprobantePago(WAID, ' video-9 ', { senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      SENDER_URL,
      templateBody({ to: NORMALIZED_TO, name: 'ejemplo_comprobante_pago', components: [{ type: 'header', parameters: [{ type: 'video', video: { id: 'video-9' } }] }] }),
      JSON_CONFIG
    ]]);
    expect(result).toStrictEqual(GRAPH_RESPONSE);
  });
});

describe('plantillas de recordatorio de pago · cuerpo con sus variables recortadas', () => {
  const DATA = { nombre: ' Ana Ruiz ', fecha: ' lunes 7 de diciembre ', monto: ' 750 ', clabe: ' 012345678901234567 ', referencia: ' REF-1 ' };

  it.each([
    ['recordatorio_de_pago1', () => sendTemplateRecordatorioPago(WAID, DATA), ['Ana Ruiz', 'lunes 7 de diciembre', '750', '012345678901234567', 'REF-1']],
    ['recordatorio_hoy_es_tu_pago', () => sendTemplateRecordatorioPagoHoy(WAID, DATA), ['750', '012345678901234567', 'REF-1']],
    ['pago_atrasado', () => sendTemplatePagoAtrasado(WAID, DATA), ['012345678901234567', 'REF-1']],
    ['regulariza_tu_pago', () => sendTemplateRegularizaTuPago(WAID, DATA), ['Ana Ruiz', '012345678901234567', 'REF-1']],
    ['pago_atrasado_cobranza', () => sendTemplatePagoAtrasadoCobranza(WAID, DATA), ['Ana Ruiz', '012345678901234567', 'REF-1']]
  ])('%s → número por defecto, destino normalizado, sus variables en orden; devuelve la respuesta de Graph', async (name, send, texts) => {
    const result = await send();
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[DEFAULT_URL, templateBody({ to: NORMALIZED_TO, name, components: [bodyComponent({ texts })] }), JSON_CONFIG]]);
    expect(result).toStrictEqual(GRAPH_RESPONSE);
  });

  it.each([
    ['recordatorio_de_pago1', () => sendTemplateRecordatorioPago(WAID, DATA, { senderPhoneNumberId: 'sender-123' })],
    ['pago_atrasado_cobranza', () => sendTemplatePagoAtrasadoCobranza(WAID, DATA, { senderPhoneNumberId: 'sender-123' })]
  ])('%s con el número que recibió → su URL', async (_name, send) => {
    await send();
    expect(boundary.axiosPost.mock.calls[0]?.[0]).toBe(SENDER_URL);
  });

  it('Graph responde sin messages → se devuelve tal cual (sin wamid)', async () => {
    boundary.axiosPost.mockResolvedValue({ data: { messaging_product: 'whatsapp' } });
    expect(await sendTemplatePagoAtrasado(WAID, DATA)).toStrictEqual({ messaging_product: 'whatsapp' });
  });

  it.each([
    ['sendTemplate', () => sendTemplate(WAID, { name: 'x', bodyParams: [] })],
    ['recordatorio_de_pago1', () => sendTemplateRecordatorioPago(WAID, DATA)],
    ['pago_atrasado_cobranza', () => sendTemplatePagoAtrasadoCobranza(WAID, DATA)]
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

  it('uploadWhatsAppMediaImage con buffer → sube y devuelve solo el mediaId', async () => {
    boundary.axiosPost.mockResolvedValue({ data: { id: 'media-78' } });
    expect(await uploadWhatsAppMediaImage({ buffer: Buffer.from('img'), filename: 'a.png', mimeType: 'image/png' })).toBe('media-78');
  });

  it('uploadWhatsAppMediaImage con url → la baja (20 s) y la sube; devuelve el mediaId', async () => {
    boundary.axiosGet.mockResolvedValue({ data: Buffer.from('img'), headers: { 'content-type': 'image/png' } });
    boundary.axiosPost.mockResolvedValue({ data: { id: 'media-79' } });
    expect(await uploadWhatsAppMediaImage({ url: 'https://ejemplo.test/foto.png?x=1' })).toBe('media-79');
    expect(boundary.axiosGet).toHaveBeenCalledWith('https://ejemplo.test/foto.png?x=1', { responseType: 'arraybuffer', timeout: 20000 });
  });

  it('uploadWhatsAppMediaImage sin buffer ni url → error', async () => {
    await expect(uploadWhatsAppMediaImage({ url: '  ' })).rejects.toThrow('uploadWhatsAppMediaImage requires buffer or url');
  });
});

// spec-25 "Reglas" / "Tests fija": después del cambio, ninguna de estas funciones llama a console.*. Hoy sí lo hacen
// (las 16 líneas que el spec borra), así que este bloque queda en pausa hasta el IMPL LISTO: entonces se quita `.skip`.
describe('spec-25 · sin console.*', () => {
  const DATA = { nombre: 'Ana', fecha: 'lunes', monto: '750', clabe: '0123', referencia: 'R' };

  it.each([
    ['sendTemplate', () => sendTemplate(WAID, { name: 'x', bodyParams: [] })],
    ['consejo_semanal_v1', () => sendTemplateConsejoSemanal(WAID, 'm')],
    ['ejemplo_comprobante_pago', () => sendTemplateEjemploComprobantePago(WAID, 'v')],
    ['recordatorio_de_pago1', () => sendTemplateRecordatorioPago(WAID, DATA)],
    ['recordatorio_hoy_es_tu_pago', () => sendTemplateRecordatorioPagoHoy(WAID, DATA)],
    ['pago_atrasado', () => sendTemplatePagoAtrasado(WAID, DATA)],
    ['regulariza_tu_pago', () => sendTemplateRegularizaTuPago(WAID, DATA)],
    ['pago_atrasado_cobranza', () => sendTemplatePagoAtrasadoCobranza(WAID, DATA)],
    ['uploadImageMedia', () => uploadImageMedia({ buffer: Buffer.from('i'), filename: 'f.jpg', mimeType: 'image/jpeg' })]
  ])('%s → no llama a console.log, console.warn ni console.error', async (_name, send) => {
    boundary.axiosPost.mockResolvedValue({ data: { id: 'media-1', messages: [{ id: 'wamid.T' }] } });
    const spies = (['log', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    await send();
    expect(spies.map((spy) => spy.mock.calls)).toStrictEqual([[], [], []]);
  });
});
