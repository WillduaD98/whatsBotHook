// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 2 de 3: la ESCALERA de botones y stages
// (inventario E1–E14, webhookController.ts:298-464), incluido su ORDEN (p.ej. un botón de plantilla del piloto se
// atiende aunque la conversación esté con un asesor). Fija el comportamiento ACTUAL.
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
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/incoming-buttons-test';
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

import { PILOTO_GANCHO_BOTON, PILOTO_MANDAR_COMPROBANTE_BOTON, PILOTO_PAGO_BOTONES, PILOTO_RACHA_BOTON } from '../shared/pilotoTemplates.constants.js';
import {
  expectMainMenu,
  expectOnlyFlow,
  expectTextReply,
  imageMsg,
  interactiveMsg,
  loadSubject,
  SEND_OPTS,
  templateButtonMsg,
  textMsg,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { ConversationFixture, IncomingSubject } from './helpers/incomingMessage.types.js';

const SLOTS = { numeroCredito: '000123' };
const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

/** Carga con una conversación en `stage` (y slots de ejemplo). */
async function withStage(stage: string, extra: ConversationFixture = {}): Promise<IncomingSubject> {
  subject = await loadSubject(incomingMocks, { stage, lastIntent: '', slots: SLOTS, subscriptionOfferPending: false, ...extra });
  return subject;
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  await withStage('start');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('E1–E2 · salir de pre-solicitud y consejo semanal', () => {
  it('E1 interactive PV_REGRESAR → texto de salida (guardado) + menú principal', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('PV_REGRESAR', 'Regresar'));
    expectTextReply(m, 'Has salido de Pre-Solicitud. Volvemos al menú principal.');
    expectMainMenu(m);
  });

  it.each([
    ['botón de plantilla "Recibir consejo"', templateButtonMsg('Recibir consejo')],
    ['interactivo con id RECIBIR_CONSEJO', interactiveMsg('RECIBIR_CONSEJO', 'Ver consejo')]
  ])('E2 %s → sendActiveWeeklyTipImages(waId, phoneNumberId)', async (_label, msg) => {
    const { run, m } = subject;
    await run(msg);
    expect(m.sendActiveWeeklyTipImages).toHaveBeenCalledWith(WAID, SEND_OPTS.senderPhoneNumberId);
    expectOnlyFlow(m, 'sendActiveWeeklyTipImages');
  });
});

describe('E3–E6 · botones del piloto (van ANTES de asesor y de cualquier stage)', () => {
  it.each(Object.entries(PILOTO_PAGO_BOTONES))('E3 botón de plantilla %s ("%s") → handlePilotoPagoBoton', async (boton, text) => {
    const { run, m } = subject;
    await run(templateButtonMsg(text));
    expect(m.handlePilotoPagoBoton).toHaveBeenCalledWith({ waId: WAID, boton, slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'handlePilotoPagoBoton');
  });

  it('E3 aunque la conversación esté en ASESOR: se atiende el botón y el flujo de asesor ni se consulta', async () => {
    const { run, m } = await withStage('ASESOR');
    await run(templateButtonMsg(PILOTO_PAGO_BOTONES.YA_PAGUE));
    expect(m.handlePilotoPagoBoton).toHaveBeenCalledTimes(1);
    expect(m.handleAsesorFlow).not.toHaveBeenCalled();
  });

  it('E3 interactivo "🧾 Mandar comprobante" equivale a YA_PAGUE', async () => {
    const { run, m } = subject;
    await run(interactiveMsg(PILOTO_MANDAR_COMPROBANTE_BOTON.id, PILOTO_MANDAR_COMPROBANTE_BOTON.title));
    expect(m.handlePilotoPagoBoton).toHaveBeenCalledWith({ waId: WAID, boton: 'YA_PAGUE', slots: SLOTS, ...SEND_OPTS });
  });

  it('E4 botón "¿Para qué sirve mi racha?" → explicarRacha', async () => {
    const { run, m } = subject;
    await run(templateButtonMsg(PILOTO_RACHA_BOTON));
    expect(m.explicarRacha).toHaveBeenCalledWith(WAID, SEND_OPTS);
    expectOnlyFlow(m, 'explicarRacha');
  });

  it('E5 foto descargada de cliente ligado → recibirComprobanteLigado y termina', async () => {
    const { run, m } = subject;
    m.recibirComprobanteLigado.mockResolvedValue(true);
    await run(imageMsg({ id: 'img-1', mime_type: 'image/jpeg' }));
    expect(m.recibirComprobanteLigado).toHaveBeenCalledWith({
      waId: WAID, type: 'image', mediaUrl: `/uploads/${WAID}-${NOW}-img-1.jpeg`, mimeType: 'image/jpeg', slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'recibirComprobanteLigado');
  });

  it('E5 cliente NO ligado (devuelve false) → sigue la escalera (sin texto: "no te entendí" + menú)', async () => {
    const { run, m } = subject;
    await run(imageMsg({ id: 'img-2', mime_type: 'image/jpeg' }));
    expect(m.recibirComprobanteLigado).toHaveBeenCalledTimes(1);
    expectTextReply(m, 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇');
    expectMainMenu(m);
  });

  it.each(['PRE_SOLICITUD:docs', 'CLIENTE:comprobante_pendiente'])('E5 en stage %s la foto NO se toma como comprobante', async (stage) => {
    const { run, m } = await withStage(stage);
    await run(imageMsg({ id: 'img-3', mime_type: 'image/jpeg' }));
    expect(m.recibirComprobanteLigado).not.toHaveBeenCalled();
  });

  it('E5 foto sin descargar (Meta no dio URL) → no se consulta el comprobante', async () => {
    const { run, m } = subject;
    m.getMediaUrl.mockResolvedValue(null);
    await run(imageMsg({ id: 'img-4', mime_type: 'image/jpeg' }));
    expect(m.recibirComprobanteLigado).not.toHaveBeenCalled();
  });

  it('E6 botón del gancho → enterRenovacion PLANTILLA', async () => {
    const { run, m } = subject;
    await run(templateButtonMsg(PILOTO_GANCHO_BOTON));
    expect(m.enterRenovacion).toHaveBeenCalledWith(WAID, { entrada: 'PLANTILLA', slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'enterRenovacion');
  });
});

describe('E7 · stage ASESOR', () => {
  it('pasa al flujo de asesor el texto, el botón, las banderas de (des)suscripción y el exitCandidate', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg('Hola'));
    expect(m.handleAsesorFlow).toHaveBeenCalledWith({
      waId: WAID,
      text: 'Hola',
      interactiveBtnId: undefined,
      wantsUnsubscribe: false,
      wantsSubscribe: false,
      unsubscribeReply:
        '✅ *Listo*\n\nTu estatus ahora es *NO SUSCRITO*. Te daremos de baja de estos *consejos GRATIS*.\n\n' +
        'Si cambias de opinión, escribe:\n*SUSCRIBIR* para activarte nuevamente.\n\n🤝 Comunidad *Tanda Ya*',
      exitCandidate: 'hola',
      ...SEND_OPTS
    });
    expectOnlyFlow(m, 'handleAsesorFlow');
  });

  it('goToMainMenu → menú principal', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleAsesorFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await run(textMsg('menu'));
    expectMainMenu(m);
  });

  it('goToFaqMenu → sendFaqMenu página 1', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleAsesorFlow.mockResolvedValue({ handled: true, goToFaqMenu: true });
    await run(textMsg('dudas'));
    expect(m.sendFaqMenu).toHaveBeenCalledWith(WAID, 1, SEND_OPTS);
  });

  it('no atendido → sigue la escalera ("hola" → menú principal)', async () => {
    const { run, m } = await withStage('ASESOR');
    await run(textMsg('hola'));
    expect(m.handleAsesorFlow).toHaveBeenCalledTimes(1);
    expectMainMenu(m);
  });

  it('"renovar" escrito con asesor → lo ve el asesor (la entrada por texto va DESPUÉS de ASESOR)', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg('renovar'));
    expect(m.enterRenovacion).not.toHaveBeenCalled();
  });
});

describe('E8–E11 · botones de navegación, cliente y "renovar"', () => {
  it('E8 NAV_MENU → menú principal completo (estado reiniciado, 3 botones con Pre-solicitud, guardado)', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('NAV_MENU', 'Menú'));
    expectMainMenu(m);
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it('E9 NAV_FAQ → sendFaqMenu página 1', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('NAV_FAQ', 'Preguntas'));
    expect(m.sendFaqMenu).toHaveBeenCalledWith(WAID, 1, SEND_OPTS);
    expectOnlyFlow(m, 'sendFaqMenu');
  });

  it('E10 CLIENTE_SOY → enterClienteMenu', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('CLIENTE_SOY', '👤 Soy cliente'));
    expect(m.enterClienteMenu).toHaveBeenCalledWith(WAID, SEND_OPTS);
    expectOnlyFlow(m, 'enterClienteMenu');
  });

  it('E11 texto "  Renovar " → enterRenovacion TEXTO', async () => {
    const { run, m } = subject;
    await run(textMsg('  Renovar '));
    expect(m.enterRenovacion).toHaveBeenCalledWith(WAID, { entrada: 'TEXTO', slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'enterRenovacion');
  });
});

describe('E12–E14 · stages con flujo propio', () => {
  it('E12 RENOVACION:* → handleRenovacionFlow con stage/type/text/botón/slots; handled → termina', async () => {
    const { run, m } = await withStage('RENOVACION:monto');
    m.handleRenovacionFlow.mockResolvedValue({ handled: true });
    await run(textMsg('5000'));
    expect(m.handleRenovacionFlow).toHaveBeenCalledWith({
      waId: WAID, stage: 'RENOVACION:monto', type: 'text', text: '5000', interactiveBtnId: undefined, slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'handleRenovacionFlow');
  });

  it('E12 goToMainMenu → menú principal', async () => {
    const { run, m } = await withStage('RENOVACION:plazo');
    m.handleRenovacionFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await run(textMsg('salir'));
    expectMainMenu(m);
  });

  it('E13 CLIENTE:* → handleClienteFlow también con mediaUrl/mimeType (foto en comprobante pendiente)', async () => {
    const { run, m } = await withStage('CLIENTE:comprobante_pendiente');
    m.handleClienteFlow.mockResolvedValue({ handled: true });
    await run(imageMsg({ id: 'img-5', mime_type: 'image/png' }));
    expect(m.handleClienteFlow).toHaveBeenCalledWith({
      waId: WAID, stage: 'CLIENTE:comprobante_pendiente', type: 'image', text: '', interactiveBtnId: undefined,
      slots: SLOTS, ...SEND_OPTS, mediaUrl: `/uploads/${WAID}-${NOW}-img-5.png`, mimeType: 'image/png'
    });
  });

  it('E13 goToMainMenu → menú principal', async () => {
    const { run, m } = await withStage('CLIENTE:menu');
    m.handleClienteFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await run(textMsg('otra cosa'));
    expectMainMenu(m);
  });

  it('E14 FAQ_MENU* → handleFaqFlow; handled → termina', async () => {
    const { run, m } = await withStage('FAQ_MENU:1');
    m.handleFaqFlow.mockResolvedValue({ handled: true });
    await run(interactiveMsg('FAQ_REQUISITOS', 'Requisitos'));
    expect(m.handleFaqFlow).toHaveBeenCalledWith({
      waId: WAID, stage: 'FAQ_MENU:1', type: 'interactive', interactiveBtnId: 'FAQ_REQUISITOS', ...SEND_OPTS
    });
    expectOnlyFlow(m, 'handleFaqFlow');
  });
});
