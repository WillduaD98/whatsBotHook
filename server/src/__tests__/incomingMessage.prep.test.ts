// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 1 de 3: PREPARACIÓN del mensaje (inventario
// P0–P8): ubicación, texto, botones, foto/documento con descarga, upsert de conversación, guardado del entrante,
// y que un fallo de un colaborador no se traga. Fija el comportamiento ACTUAL (antes webhookController.ts:142-266;
// desde spec-02 Fase 2: services/incomingMessage.service.ts, mappers/incomingMessage.mapper.ts e incomingMedia.service.ts).
// Pieza bajo prueba real; aislados (WD 2026-11-11): whatsapp.service, media.service, context.service y flows/*,
// conservando sus exports puros. Ver helpers/incomingMessageFixtures.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno y colaboradores aislados: setup/escalera.setup.ts (proyecto vitest "escalera", spec-03c).
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import {
  documentMsg,
  expectMainMenu,
  expectNoOtherFlow,
  imageMsg,
  interactiveMsg,
  loadSubject,
  MEDIA_BYTES,
  MEDIA_URL,
  MESSAGE_ID,
  PHONE_NUMBER_ID,
  SEND_OPTS,
  templateButtonMsg,
  textMsg,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject } from './helpers/incomingMessage.types.js';

/** spec-48: lo que le queda a un número que no ha recibido archivos hoy (300 MB); es el corte de la descarga. */
const FULL_DAILY_QUOTA = 300 * 1024 * 1024;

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

// spec-12 (paso 1): se borró el flujo de ubicación viejo. La ubicación se ofrece primero al flujo de prospectos (T7); si
// no es suya, ya no se desvía: sigue el camino de cualquier mensaje (conversación, historial y escalera).
describe('P0 · ubicación', () => {
  it('location que no es del flujo de prospectos → camino normal: asegura la conversación y guarda el entrante', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, type: 'location', location: { latitude: '19.4326', longitude: '-99.1332' } });

    // spec-11: primero se ofrece al flujo de prospectos (paso de ubicación, T7); devolvió false.
    expect(m.handleProspectLocation).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS, location: { lat: 19.4326, lng: -99.1332 } });
    expect(m.upsertConversation).toHaveBeenCalledWith({ waId: WAID });
    // spec-28 (cambio declarado, aclaración del Arquitecto 2026-12-09 sobre lo aprobado por WD): toda ubicación se guarda
    // como "📍 Ubicación compartida" (antes text: '') con sus coordenadas en `location`, sin mediaUrl.
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: '📍 Ubicación compartida', type: 'location', messageId: MESSAGE_ID, location: { lat: 19.4326, lng: -99.1332 }
    });
  });

  // spec-28 (cambio declarado, aprobado por WD 2026-12-09: "me parece bien ambas recomendaciones"): antes terminaba sin
  // conversación ni historial; ahora la ubicación del prospecto renueva la conversación y queda en el chat como
  // "📍 Ubicación compartida" con sus coordenadas en `location`, sin mediaUrl. La escalera sigue sin correr.
  it('location del prospecto en el paso de ubicación (handleProspectLocation → true) → renueva la conversación, queda en el historial y la escalera no corre', async () => {
    const { run, m } = subject;
    m.handleProspectLocation.mockResolvedValue(true);
    await run({ from: WAID, id: MESSAGE_ID, type: 'location', location: { latitude: '21.125', longitude: '-101.686' } });
    expect(m.handleProspectLocation).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS, location: { lat: 21.125, lng: -101.686 } });
    expect(m.upsertConversation).toHaveBeenCalledWith({ waId: WAID });
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: '📍 Ubicación compartida', type: 'location', messageId: MESSAGE_ID, location: { lat: 21.125, lng: -101.686 }
    });
    // spec-28 punto 7 (WD "si, apruebo"): se guarda ANTES de que la atienda su flujo, para que en el chat salga la
    // ubicación antes de la lista de montos. Una ubicación no trae palabra de campaña: no se registra origen.
    const [savedOrder] = m.saveIncomingMessage.mock.invocationCallOrder;
    const [flowOrder] = m.handleProspectLocation.mock.invocationCallOrder;
    expect(savedOrder).toBeLessThan(flowOrder ?? 0);
    expect(m.recordCampaignTouch).not.toHaveBeenCalled();
    expectNoOtherFlow(m, 'handleProspectLocation');
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.sendButtons).not.toHaveBeenCalled();
  });

  // spec-28, borde aprobado por WD (2026-12-09: "si apruebo"): coordenadas que no son número → el mensaje queda en el
  // historial con su texto, sin `location` ni mediaUrl. Lo que recibe handleProspectLocation en este caso no se fija
  // (deuda aparte, §17).
  it('location con coordenadas que no son número → se guarda "📍 Ubicación compartida" sin location', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, type: 'location', location: { latitude: 'abc', longitude: '-101.686' } });
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({ waId: WAID, text: '📍 Ubicación compartida', type: 'location', messageId: MESSAGE_ID });
  });

  it('type "location" sin objeto location → no se ofrece al flujo de prospectos (sigue el flujo normal)', async () => {
    const { run, m } = subject;
    await run({ from: WAID, id: MESSAGE_ID, type: 'location' });
    expect(m.handleProspectLocation).not.toHaveBeenCalled();
    expect(m.upsertConversation).toHaveBeenCalledWith({ waId: WAID });
  });
});


describe('P1/P6/P7 · texto, conversación y guardado del entrante', () => {
  it('texto con espacios → se guarda recortado, con type "text" y su messageId', async () => {
    const { run, m } = subject;
    await run(textMsg('   hola   '));
    expect(m.upsertConversation).toHaveBeenCalledWith({ waId: WAID });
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
    const { processIncomingMessage } = await import('../services/incomingMessage.service.js');
    await processIncomingMessage({
      waId: '5215512345678', messageId: MESSAGE_ID, inboundPhoneNumberId: PHONE_NUMBER_ID,
      msg: imageMsg({ id: 'img-1', mime_type: 'image/jpeg', caption: 'mi pago' })
    });

    expect(m.getMediaUrl).toHaveBeenCalledWith({ mediaId: 'img-1' });
    expect(m.downloadMedia).toHaveBeenCalledWith({ mediaUrl: MEDIA_URL, filename: `525512345678-${NOW}-img-1.jpeg`, maxBytes: FULL_DAILY_QUOTA });
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: '5215512345678', text: 'mi pago', type: 'image', messageId: MESSAGE_ID,
      mediaUrl: `/uploads/525512345678-${NOW}-img-1.jpeg`, mimeType: 'image/jpeg', caption: 'mi pago', mediaBytes: MEDIA_BYTES
    });
  });

  it('sin mime_type → extensión "jpg"', async () => {
    const { run, m } = subject;
    await run(imageMsg({ id: 'img-2' }));
    expect(m.downloadMedia).toHaveBeenCalledWith({ mediaUrl: MEDIA_URL, filename: `${WAID}-${NOW}-img-2.jpg`, maxBytes: FULL_DAILY_QUOTA });
  });

  it.each([
    ['Meta no da URL', (s: IncomingSubject) => s.m.getMediaUrl.mockResolvedValue(null)],
    ['la descarga falla (FAILED)', (s: IncomingSubject) => s.m.downloadMedia.mockResolvedValue({ status: 'FAILED' })],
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
    expect(m.downloadMedia).toHaveBeenCalledWith({ mediaUrl: MEDIA_URL, filename: `${WAID}-${NOW}-doc-1.${ext}`, maxBytes: FULL_DAILY_QUOTA });
  });

  it('el nombre original es el texto y el caption; se guarda con mediaUrl y mimeType', async () => {
    const { run, m } = subject;
    await run(documentMsg({ id: 'doc-2', filename: 'estado.pdf', mime_type: 'application/pdf' }));
    expect(m.saveIncomingMessage).toHaveBeenCalledWith({
      waId: WAID, text: 'estado.pdf', type: 'document', messageId: MESSAGE_ID,
      mediaUrl: `/uploads/${WAID}-${NOW}-doc-2.pdf`, mimeType: 'application/pdf', caption: 'estado.pdf', mediaBytes: MEDIA_BYTES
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
