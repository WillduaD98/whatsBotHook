// Caracterización de controllers/messages.controller.ts (spec-08 paso 1a.1), parte 2: las plantillas que el panel
// manda desde el chat, por HTTP con los routers y requireAuth reales. Movido tal cual de messages.routes.test.ts
// (spec-28, para no pasar de 300 líneas); misma frontera falsa: setup/clientes.setup.ts (modelos, WhatsApp, uploads en
// un tmp dir); context.service corre real. Lo que se fija:
// - Video de comprobante: archivo obligatorio (400). Se sube a Meta, se manda la plantilla con ese media id, se guarda
//   una copia en uploads/template y el mensaje en el historial; si Meta no devuelve id, el historial genera uno propio.
// - Plantilla del piloto (piloto-template) desde el panel.
// - Las dos responden el mensaje guardado como MessageDto (spec-08 D10; spec-28: con `location: null`). Cualquier falla
//   de BD o de Meta → 500 con un mensaje genérico.
import { AxiosError, AxiosHeaders } from 'axios';
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { clienteMocks as m, OUT_IDS, persistMessagesAs, savedMessages, tmpUploads, withCatalog } from './helpers/clienteModuleMocks.js';
import { MP4_BYTES, PANEL_WAID, SAVED_AT, SAVED_ID, SAVED_WAID, VIDEO_NAME, videoForm } from './helpers/messagesRoutesFixtures.js';
import { CREDIT, PILOTO, STREAK, STREAK_PREVIEW } from './helpers/pilotoFixtures.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';

describe('POST /api/chats/:waId/payment-proof-example · plantilla con el video de cómo hacer válido el comprobante', () => {
  it('sin archivo → 400 sin subir ni mandar nada', async () => {
    expect(await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, json: {} })).toStrictEqual({
      status: 400,
      text: JSON.stringify({ message: 'headerVideo is required' })
    });
    expect(m.uploadImageMedia).not.toHaveBeenCalled();
    expect(m.sendTemplateEjemploComprobantePago).not.toHaveBeenCalled();
  });

  it('sube el video, manda la plantilla con su media id, guarda la copia en uploads/template y el mensaje en el historial', async () => {
    persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
    const result = await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, form: videoForm({ filename: VIDEO_NAME }) });
    expect(result.status).toBe(200);

    expect(m.uploadImageMedia).toHaveBeenCalledWith({
      buffer: MP4_BYTES,
      filename: expect.stringMatching(/^\d+-[0-9a-f]+-como-pagar\.mp4$/),
      mimeType: 'video/mp4'
    });
    expect(m.sendTemplateEjemploComprobantePago).toHaveBeenCalledWith({ to: PANEL_WAID, mediaId: 'media-gancho-1' });

    const [saved] = savedMessages();
    expect(saved).toEqual(expect.objectContaining({
      waId: SAVED_WAID,
      text: '📹 Video: cómo hacer válido tu comprobante de pago',
      messageId: OUT_IDS.template,
      type: 'template',
      mediaUrl: expect.stringMatching(/^\/uploads\/template\/\d+-[0-9a-f]+-como-pagar\.mp4$/),
      mimeType: 'video/mp4',
      metadata: { template: 'ejemplo_comprobante_pago' }
    }));
    const copy = tmpUploads.resolveUploadsPath('template', path.basename(String(saved?.mediaUrl)));
    expect(fs.readFileSync(copy)).toStrictEqual(MP4_BYTES);
  });

  it('responde el mensaje guardado como DTO (spec-08)', async () => {
    persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
    const result = await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, form: videoForm({ filename: VIDEO_NAME }) });
    expect(parseJson(result.text)).toStrictEqual({
      id: SAVED_ID, waId: SAVED_WAID, direction: 'outgoing', text: '📹 Video: cómo hacer válido tu comprobante de pago', type: 'template',
      mediaUrl: expect.stringMatching(/^\/uploads\/template\/\d+-[0-9a-f]+-como-pagar\.mp4$/), mimeType: 'video/mp4',
      metadata: { template: 'ejemplo_comprobante_pago' }, status: 'sent', location: null, createdAt: '2026-12-03T18:30:00.000Z'
    });
  });

  it('espacios en las orillas del nombre original → se quitan antes de armar el nombre en disco (bordes Zod, WD)', async () => {
    await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, form: videoForm({ filename: '   Como Pagar.mp4' }) });
    expect(savedMessages()[0]?.mediaUrl).toMatch(/^\/uploads\/template\/\d+-[0-9a-f]+-como-pagar\.mp4$/);
  });

  it('Meta no devuelve id del mensaje → el historial genera uno propio ("out-…")', async () => {
    m.sendTemplateEjemploComprobantePago.mockResolvedValue(undefined);
    await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, form: videoForm({ filename: VIDEO_NAME }) });
    expect(savedMessages()[0]?.messageId).toMatch(/^out-\d+-[a-z0-9]+$/);
  });

  it('falla la subida a Meta → 500 con mensaje genérico, sin mandar la plantilla ni guardar', async () => {
    m.uploadImageMedia.mockRejectedValue(new Error('Meta caído'));
    expect(await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-proof-example`, form: videoForm({ filename: VIDEO_NAME }) })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error sending payment proof example template' })
    });
    expect(m.sendTemplateEjemploComprobantePago).not.toHaveBeenCalled();
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});

describe('POST /api/chats/:waId/piloto-template · plantilla del piloto desde el panel', () => {
  it('responde el mensaje guardado como DTO (spec-08, WD)', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
    const result = await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/piloto-template`, json: { ...STREAK } });
    expect(result.status).toBe(200);
    expect(parseJson(result.text)).toStrictEqual({
      id: SAVED_ID, waId: SAVED_WAID, direction: 'outgoing', text: STREAK_PREVIEW, type: 'template',
      metadata: { template: 'streak_alert', variables: ['RUIZ LOPEZ ANA MARIA', '1,500', 'vie 30 oct', '4', '4'] }, status: 'sent',
      location: null, createdAt: '2026-12-03T18:30:00.000Z'
    });
  });
  it('un campo que no es texto (monto número) → 400 DATOS_INVALIDOS sin enviar ni guardar (spec-12 ronda 4, WD)', async () => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    const result = await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/piloto-template`, json: { ...STREAK, monto: 1500 } });
    expect(result.status).toBe(400);
    expect(parseJson(result.text)).toStrictEqual({ message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' });
    expect(m.sendTemplate).not.toHaveBeenCalled();
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
  // spec-12 ronda 5b, aprobado por WD (2026-12-07: "okay, esta bien, mandalo, haganlo con zod"): el error de Meta se
  // valida con Zod. Un cuerpo de forma rara ya no sale como 502 "#abc …": es falla nuestra → 500 genérico, sin guardar.
  it.each([
    { label: 'code como texto', data: { error: { code: 'abc', message: 'algo raro' } } },
    { label: 'error que no es objeto', data: { error: 'algo raro' } }
  ])('Meta rechaza con un cuerpo de forma rara ($label) → 500 genérico, sin guardar (5b, WD)', async ({ data }) => {
    withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
    m.sendTemplate.mockRejectedValue(
      new AxiosError('Request failed with status code 400', 'ERR_BAD_REQUEST', undefined, undefined, {
        data,
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() }
      })
    );
    const result = await panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/piloto-template`, json: { ...STREAK } });
    expect(result.status).toBe(500);
    expect(parseJson(result.text)).toStrictEqual({ message: 'Error interno del servidor' });
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});
