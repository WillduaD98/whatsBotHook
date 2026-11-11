// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 1 de 3: PREPARACIÓN del mensaje (inventario
// P0–P8): ubicación, texto, botones, foto/documento con descarga, upsert de conversación, guardado del entrante,
// y que un fallo de un colaborador no se traga. Fija el comportamiento ACTUAL (webhookController.ts:142-266).
// Pieza bajo prueba real; aislados (WD 2026-11-11): whatsapp.service, media.service, context.service y flows/*,
// conservando sus exports puros. Ver helpers/incomingMessageFixtures.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse; dotenv neutralizado: nunca se carga el .env real (§14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/incoming-prep-test';
  process.env.JWT_SECRET = 'test-jwt-secret-incoming';
});
vi.mock('dotenv', () => ({ default: { config: () => ({ parsed: {} }) } }));

// Una sola instancia de los colaboradores falsos para todo el archivo (estable entre vi.resetModules).
const { incomingMocks, withMocks } = await vi.hoisted(async () => import('./helpers/incomingMessageMocks.js'));
type Original = Record<string, unknown>;
vi.mock('../services/whatsapp.service.js', async (orig) => withMocks('whatsapp', await orig<Original>()));
vi.mock('../services/media.service.js', async (orig) => withMocks('media', await orig<Original>()));
vi.mock('../services/context.service.js', async (orig) => withMocks('context', await orig<Original>()));
vi.mock('../flows/location.flow.js', async (orig) => withMocks('location', await orig<Original>()));
vi.mock('../flows/weeklyTip.flow.js', async (orig) => withMocks('weeklyTip', await orig<Original>()));
vi.mock('../flows/pilotoPago.flow.js', async (orig) => withMocks('pilotoPago', await orig<Original>()));
vi.mock('../flows/pilotoRacha.flow.js', async (orig) => withMocks('pilotoRacha', await orig<Original>()));
vi.mock('../flows/renovacion.flow.js', async (orig) => withMocks('renovacion', await orig<Original>()));
vi.mock('../flows/asesor.flow.js', async (orig) => withMocks('asesor', await orig<Original>()));
vi.mock('../flows/cliente.flow.js', async (orig) => withMocks('cliente', await orig<Original>()));
vi.mock('../flows/faq.flow.js', async (orig) => withMocks('faq', await orig<Original>()));
vi.mock('../flows/engage.flow.js', async (orig) => withMocks('engage', await orig<Original>()));
vi.mock('../flows/preSolicitud.flow.js', async (orig) => withMocks('preSolicitud', await orig<Original>()));

import {
  documentMsg,
  expectMainMenu,
  expectNoOtherFlow,
  imageMsg,
  interactiveMsg,
  loadSubject,
  MEDIA_URL,
  MESSAGE_ID,
  PHONE_NUMBER_ID,
  templateButtonMsg,
  textMsg,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject } from './helpers/incomingMessage.types.js';

/** Hora fija: el nombre del archivo descargado lleva `Date.now()`. */
const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  subject = await loadSubject(incomingMocks);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('P0 · ubicación', () => {
  it('location → handleLocationFlow con lat/lon como número; sin upsert, sin guardar el entrante, nada más', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, type: 'location', location: { latitude: '19.4326', longitude: '-99.1332' } });

    expect(m.handleLocationFlow).toHaveBeenCalledWith({
      waId: WAID, lat: 19.4326, lon: -99.1332, messageId: MESSAGE_ID, senderPhoneNumberId: PHONE_NUMBER_ID
    });
    expect(m.upsertConversation).not.toHaveBeenCalled();
    expect(m.saveIncomingMessage).not.toHaveBeenCalled();
    expectNoOtherFlow(m, 'handleLocationFlow');
  });

  it('type "location" sin objeto location → no es la rama de ubicación (sigue el flujo normal)', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, type: 'location' });
    expect(m.handleLocationFlow).not.toHaveBeenCalled();
    expect(m.upsertConversation).toHaveBeenCalledWith(WAID);
  });
});

describe('P1/P6/P7 · texto, conversación y guardado del entrante', () => {
  it('texto con espacios → se guarda recortado, con type "text" y su messageId', async () => {
    const { run, m } = subject;
    await run(textMsg('   hola   '));
    expect(m.upsertConversation).toHaveBeenCalledWith(WAID);
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({ waId: WAID, text: 'hola', type: 'text', messageId: MESSAGE_ID });
  });

  it('mensaje sin type → se trata como "text"', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, text: { body: 'hola' } });
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({ waId: WAID, text: 'hola', type: 'text', messageId: MESSAGE_ID });
  });

  it('si guardar el entrante falla (p.ej. messageId duplicado), la escalera sigue y responde', async () => {
    const { run, m } = subject;
    m.saveIncomingMessage.mockRejectedValue(new Error('E11000 duplicate key'));
    await run(textMsg('hola'));
    expectMainMenu(m);
  });

  it('upsertConversation devuelve null → stage "start" por defecto (no truena)', async () => {
    subject = await loadSubject(incomingMocks, null);
    await subject.run(textMsg('hola'));
    expectMainMenu(subject.m);
  });
});

describe('P2/P3 · botones: texto con que se guarda', () => {
  it.each([
    ['plantilla con payload distinto del texto', templateButtonMsg('Texto visible', 'PAYLOAD_X'), 'button', 'Botón: Texto visible (PAYLOAD_X)'],
    ['plantilla sin payload (id = texto)', { from: WAID, id: MESSAGE_ID, type: 'button', button: { text: 'Texto visible' } }, 'button', 'Botón: Texto visible'],
    ['interactivo con título', interactiveMsg('OPCION_X', 'Opción X'), 'interactive', 'Botón: Opción X (OPCION_X)'],
    ['fila de lista con título', interactiveMsg('FILA_X', 'Fila X', 'list_reply'), 'interactive', 'Botón: Fila X (FILA_X)'],
    ['interactivo sin título (el id es el texto)', interactiveMsg('SOLO_ID'), 'interactive', 'Botón: SOLO_ID']
  ])('%s → "%s"', async (_label, msg, type, savedText) => {
    const { run, m } = subject;
    await run(msg);
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({ waId: WAID, text: savedText, type, messageId: MESSAGE_ID });
  });
});

describe('P4 · foto', () => {
  it('con caption → pide URL, descarga como <waId normalizado>-<ahora>-<id>.<ext MIME> y guarda mediaUrl/mimeType/caption', async () => {
    const { m } = subject;
    // El waId llega con 521: el nombre del archivo usa normalizeTo (52…).
    const { processIncomingMessage } = await import('../controllers/webhookController.js');
    await processIncomingMessage({
      waId: '5215512345678', messageId: MESSAGE_ID, inboundPhoneNumberId: PHONE_NUMBER_ID,
      msg: imageMsg({ id: 'img-1', mime_type: 'image/jpeg', caption: 'mi pago' })
    });

    expect(m.getMediaUrl).toHaveBeenCalledWith('img-1');
    expect(m.downloadMedia).toHaveBeenCalledWith(MEDIA_URL, `525512345678-${NOW}-img-1.jpeg`);
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: '5215512345678', text: 'mi pago', type: 'image', messageId: MESSAGE_ID,
      mediaUrl: `/uploads/525512345678-${NOW}-img-1.jpeg`, mimeType: 'image/jpeg', caption: 'mi pago'
    });
  });

  it('sin mime_type → extensión "jpg"', async () => {
    const { run, m } = subject;
    await run(imageMsg({ id: 'img-2' }));
    expect(m.downloadMedia).toHaveBeenCalledWith(MEDIA_URL, `${WAID}-${NOW}-img-2.jpg`);
  });

  it.each([
    ['Meta no da URL', (s: IncomingSubject) => s.m.getMediaUrl.mockResolvedValue(null)],
    ['la descarga devuelve null', (s: IncomingSubject) => s.m.downloadMedia.mockResolvedValue(null)],
    ['getMediaUrl lanza', (s: IncomingSubject) => s.m.getMediaUrl.mockRejectedValue(new Error('meta caída'))]
  ])('%s → no truena y el entrante se guarda SIN mediaUrl', async (_label, makeItFail) => {
    makeItFail(subject);
    await subject.run(imageMsg({ id: 'img-3', mime_type: 'image/png' }));
    expect(subject.m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: '', type: 'image', messageId: MESSAGE_ID, mimeType: 'image/png'
    });
  });
});

describe('P5 · documento', () => {
  it.each([
    ['extensión del nombre, en minúsculas', 'Recibo.PDF', 'application/pdf', 'pdf'],
    ['sin extensión en el nombre → la del MIME', 'recibo', 'application/pdf', 'pdf'],
    ['sin extensión ni MIME → "bin"', 'recibo', undefined, 'bin'],
    ['extensión con signos → solo [a-z0-9]', 'recibo.p-d_f', 'application/pdf', 'pdf']
  ])('%s (%s) → .%s', async (_label, filename, mimeType, ext) => {
    const { run, m } = subject;
    await run(documentMsg({ id: 'doc-1', filename, ...(mimeType ? { mime_type: mimeType } : {}) }));
    expect(m.downloadMedia).toHaveBeenCalledWith(MEDIA_URL, `${WAID}-${NOW}-doc-1.${ext}`);
  });

  it('el nombre original es el texto y el caption; se guarda con mediaUrl y mimeType', async () => {
    const { run, m } = subject;
    await run(documentMsg({ id: 'doc-2', filename: 'estado.pdf', mime_type: 'application/pdf' }));
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: 'estado.pdf', type: 'document', messageId: MESSAGE_ID,
      mediaUrl: `/uploads/${WAID}-${NOW}-doc-2.pdf`, mimeType: 'application/pdf', caption: 'estado.pdf'
    });
  });

  it('documento sin id → no pide URL ni descarga, pero se guarda', async () => {
    const { run, m } = subject;
    await run(documentMsg({ filename: 'x.pdf', mime_type: 'application/pdf' }));
    expect(m.getMediaUrl).not.toHaveBeenCalled();
    expect(m.saveIncomingMessage).toHaveBeenCalledTimes(1);
  });
});

describe('fallos de colaboradores (no se tragan: el worker reintenta)', () => {
  it.each([
    ['upsertConversation', textMsg('hola'), (s: IncomingSubject) => s.m.upsertConversation.mockRejectedValue(new Error('mongo caído'))],
    ['sendButtons del menú', textMsg('hola'), (s: IncomingSubject) => s.m.sendButtons.mockRejectedValue(new Error('meta caída'))],
    ['un flujo (enterClienteMenu)', interactiveMsg('CLIENTE_SOY', '👤 Soy cliente'), (s: IncomingSubject) => s.m.enterClienteMenu.mockRejectedValue(new Error('flujo falló'))]
  ])('falla %s → la promesa se rechaza con ese error', async (_label, msg, makeItFail) => {
    makeItFail(subject);
    await expect(subject.run(msg)).rejects.toThrow();
  });
});
