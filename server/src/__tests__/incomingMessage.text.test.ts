// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 3 de 3: TEXTO LIBRE e INTENCIONES (inventario
// E15–E35, webhookController.ts:466-673) y la bandera PRE_SOLICITUD_ENABLED. Fija el comportamiento ACTUAL.
// Los describe "Fase 1c · …" fijan las reglas nuevas de E15 ("no soy cliente"), E17 ("regres") y E19 (baja por texto
// desactivada), decididas por WD el 2026-11-11 (spec-02 Fase 1c).
// E33 (intención FAQ_MENU) no tiene test: detectIntent nunca devuelve FAQ_MENU y forcedIntent solo es PRE_SOLICITUD,
// así que hoy esa rama es inalcanzable.
// Pieza bajo prueba real; aislados (WD 2026-11-11): whatsapp.service, media.service, context.service y flows/*.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config/env.ts exige estas variables al importarse; dotenv neutralizado: nunca se carga el .env real (§14).
vi.hoisted(() => {
  process.env.VERIFY_TOKEN = 'test-verify-token';
  process.env.WHATSAPP_TOKEN = 'test-whatsapp-token';
  process.env.PHONE_NUMBER_ID = 'test-phone-number-id';
  process.env.GRAPH_VERSION = 'v0.0';
  process.env.META_APP_SECRET = 'test-meta-app-secret';
  process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/incoming-text-test';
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

import { buildReply } from '../services/router.service.js';
import {
  CLIENTE_BUTTON,
  documentMsg,
  expectMainMenu,
  expectOnlyFlow,
  expectTextReply,
  FAQ_BUTTON,
  formatInteractive,
  interactiveMsg,
  loadSubject,
  NAV_MENU_BUTTON,
  PRE_BUTTON,
  SEND_OPTS,
  textMsg,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { ConversationFixture, IncomingSubject, TestButton } from './helpers/incomingMessage.types.js';

const SLOTS = { numeroCredito: '000123' };
const UNSUBSCRIBE_REPLY =
  '✅ *Listo*\n\nTu estatus ahora es *NO SUSCRITO*. Te daremos de baja de estos *consejos GRATIS*.\n\n' +
  'Si cambias de opinión, escribe:\n*SUSCRIBIR* para activarte nuevamente.\n\n🤝 Comunidad *Tanda Ya*';
const UNKNOWN_REPLY = 'Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇';
const USE_BUTTONS_REPLY = 'Para avanzar, usa los botones del menú.';
const NEXT_STEP_BODY = '¿Qué quieres hacer ahora?';
const NEXT_STEP_FAQ: TestButton = { id: 'MENU_FAQ', title: 'Preguntas 📌' };
let subject: IncomingSubject;

async function withConversation(extra: ConversationFixture): Promise<IncomingSubject> {
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: SLOTS, subscriptionOfferPending: false, ...extra });
  return subject;
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await withConversation({});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('E15–E18 · atajos de texto fuera de ENGAGE / PRE_SOLICITUD', () => {
  it('E15 "Soy cliente" → enterClienteMenu', async () => {
    await subject.run(textMsg('Soy cliente'));
    expect(subject.m.enterClienteMenu).toHaveBeenCalledWith(WAID, SEND_OPTS);
    expectOnlyFlow(subject.m, 'enterClienteMenu');
  });

  it('E15 dentro de ENGAGE "soy cliente" NO abre el menú de cliente (lo ve su flujo)', async () => {
    const { run, m } = await withConversation({ stage: 'ENGAGE:q1' });
    m.handleEngageFlow.mockResolvedValue({ handled: true });
    await run(textMsg('soy cliente'));
    expectOnlyFlow(m, 'handleEngageFlow');
  });

  it('E16 "retomar" → texto (guardado) + botones "Selecciona:" [Menú, Pre-solicitud] guardados como interactive', async () => {
    const { run, m } = subject;
    await run(textMsg('Retomar'));
    expectTextReply(m, '🙌 ¡Claro! Vamos a retomarlo.\n\nElige una opción:');
    expect(m.sendButtons).toHaveBeenCalledWith(WAID, 'Selecciona:', [NAV_MENU_BUTTON, PRE_BUTTON], SEND_OPTS);
    expect(m.saveOutgoingMessage).toHaveBeenCalledWith({
      waId: WAID, text: formatInteractive('Selecciona:', [NAV_MENU_BUTTON, PRE_BUTTON]), messageId: 'wamid-out-buttons', type: 'interactive'
    });
  });

  it.each(['0', 'regresar', 'Menú', 'MENU'])('E17/E18 %j → menú principal', async (text) => {
    await subject.run(textMsg(text));
    expectMainMenu(subject.m);
  });
});

describe('E20–E22 · suscripción por texto', () => {
  it('E20 con oferta pendiente + "sí, suscribirme" → SUSCRITO, stage start, texto de cobertura y menú', async () => {
    const { run, m } = await withConversation({ subscriptionOfferPending: true });
    await run(textMsg('sí, suscribirme'));
    expect(m.updateConversationState).toHaveBeenCalledWith(WAID, {
      subscriptionStatus: 'SUSCRITO', subscriptionOfferPending: false, stage: 'start', lastIntent: 'SALUDO'
    });
    expectTextReply(m, '✅ Listo. Quedaste suscrito para recibir consejos semanales por WhatsApp y te avisaremos cuando tengamos cobertura.');
    expectMainMenu(m);
  });

  it('E21 con oferta pendiente + "No" → apaga la oferta y menú, sin texto extra', async () => {
    const { run, m } = await withConversation({ subscriptionOfferPending: true });
    await run(textMsg('No'));
    expect(m.updateConversationState).toHaveBeenCalledWith(WAID, { subscriptionOfferPending: false, stage: 'start', lastIntent: 'SALUDO' });
    expect(m.sendText).not.toHaveBeenCalled();
    expectMainMenu(m);
  });

  it('E21 con oferta pendiente + otro texto → la oferta sigue y baja la escalera ("no te entendí")', async () => {
    const { run, m } = await withConversation({ subscriptionOfferPending: true });
    await run(textMsg('tal vez'));
    expect(m.updateConversationState).not.toHaveBeenCalledWith(WAID, expect.objectContaining({ subscriptionStatus: expect.any(String) }));
    expectTextReply(m, UNKNOWN_REPLY);
  });

  it('E22 sin oferta + "quiero suscribirme" → SUSCRITO + texto, sin menú ni cambio de stage', async () => {
    const { run, m } = subject;
    await run(textMsg('quiero suscribirme'));
    expect(m.updateConversationState).toHaveBeenCalledWith(WAID, { subscriptionStatus: 'SUSCRITO', subscriptionOfferPending: false });
    expectTextReply(m, '✅ Listo. Quedaste suscrito para recibir consejos semanales por WhatsApp.');
    expect(m.sendButtons).not.toHaveBeenCalled();
  });
});

describe('E23–E27 · botones del menú, números, "solo…" y entrada a ENGAGE', () => {
  it('E23 MENU_FAQ → sendFaqMenu página 1', async () => {
    await subject.run(interactiveMsg('MENU_FAQ', 'Tengo dudas 📌'));
    expect(subject.m.sendFaqMenu).toHaveBeenCalledWith(WAID, 1, SEND_OPTS);
    expectOnlyFlow(subject.m, 'sendFaqMenu');
  });

  it('E24 MENU_PRE → fuerza PRE_SOLICITUD → enterPreSolicitud', async () => {
    await subject.run(interactiveMsg('MENU_PRE', 'Pre-solicitud ✅'));
    expect(subject.m.enterPreSolicitud).toHaveBeenCalledWith(WAID, { slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterPreSolicitud');
  });

  it.each(['8000', 'solo saludar'])('E25/E26 %j → "usa los botones" + menú', async (text) => {
    await subject.run(textMsg(text));
    expectTextReply(subject.m, USE_BUTTONS_REPLY);
    expectMainMenu(subject.m);
  });

  it('E26 "solo" (4 letras) no es la regla de "solo…": cae en "no te entendí"', async () => {
    await subject.run(textMsg('solo'));
    expectTextReply(subject.m, UNKNOWN_REPLY);
  });

  it.each(['APLICO', 'quiero información', 'mas informacion'])('E27 %j → enterEngageFlow', async (text) => {
    await subject.run(textMsg(text));
    expect(subject.m.enterEngageFlow).toHaveBeenCalledWith(WAID, { slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterEngageFlow');
  });
});

describe('E28–E31 · ENGAGE, asesor y pre-solicitud', () => {
  it('E28 stage ENGAGE: números o "APLICO" van a handleEngageFlow (no a E25/E27); goToMainMenu → menú', async () => {
    const { run, m } = await withConversation({ stage: 'ENGAGE:q2' });
    m.handleEngageFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await run(textMsg('8000'));
    expect(m.handleEngageFlow).toHaveBeenCalledWith({
      waId: WAID, stage: 'ENGAGE:q2', text: '8000', interactiveBtnId: undefined, slots: SLOTS, ...SEND_OPTS
    });
    expect(m.enterEngageFlow).not.toHaveBeenCalled();
    expectMainMenu(m);
  });

  it('E29 "quiero hablar con un asesor" → enterAsesor', async () => {
    await subject.run(textMsg('quiero hablar con un asesor'));
    expect(subject.m.enterAsesor).toHaveBeenCalledWith(WAID, SEND_OPTS);
    expectOnlyFlow(subject.m, 'enterAsesor');
  });

  it('E29 en PRE_SOLICITUD pedir asesor NO entra a asesor: lo atiende el flujo de pre-solicitud', async () => {
    const { run, m } = await withConversation({ stage: 'PRE_SOLICITUD:docs' });
    m.handlePreSolicitudFlow.mockResolvedValue({ handled: true });
    await run(textMsg('quiero hablar con un asesor'));
    expectOnlyFlow(m, 'handlePreSolicitudFlow');
  });

  it('E30 lastIntent PRE_SOLICITUD fuera del stage → enterPreSolicitud (aun con "hola")', async () => {
    const { run, m } = await withConversation({ lastIntent: 'PRE_SOLICITUD' });
    await run(textMsg('hola'));
    expect(m.enterPreSolicitud).toHaveBeenCalledWith(WAID, { slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'enterPreSolicitud');
  });

  it.each([
    ['PV_ACEPTO (acepta privacidad)', interactiveMsg('PV_ACEPTO', 'Acepto'), { type: 'interactive', text: 'Acepto', interactiveBtnId: 'PV_ACEPTO', acceptedPrivacy: true, documentMimeType: undefined }],
    ['un PDF', documentMsg({ id: 'doc-1', filename: 'ine.pdf', mime_type: 'application/pdf' }), { type: 'document', text: 'ine.pdf', interactiveBtnId: undefined, acceptedPrivacy: false, documentMimeType: 'application/pdf' }]
  ])('E30 stage PRE_SOLICITUD + %s → handlePreSolicitudFlow con esos datos', async (_label, msg, expected) => {
    const { run, m } = await withConversation({ stage: 'PRE_SOLICITUD:consent' });
    m.handlePreSolicitudFlow.mockResolvedValue({ handled: true });
    await run(msg);
    expect(m.handlePreSolicitudFlow).toHaveBeenCalledWith({ waId: WAID, stage: 'PRE_SOLICITUD:consent', slots: SLOTS, ...SEND_OPTS, ...expected });
  });

  it('E30 goToMainMenu → menú; no atendido → buildReply(UNKNOWN) SIN botones de siguiente paso', async () => {
    const pre = await withConversation({ stage: 'PRE_SOLICITUD:consent' });
    pre.m.handlePreSolicitudFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await pre.run(textMsg('salir'));
    expectMainMenu(pre.m);

    const next = await withConversation({ stage: 'PRE_SOLICITUD:consent' });
    await next.run(textMsg('xyzzy'));
    expectTextReply(next.m, buildReply('UNKNOWN'));
    expect(next.m.updateConversationState).toHaveBeenCalledWith(WAID, { lastIntent: 'UNKNOWN' });
    expect(next.m.sendButtons).not.toHaveBeenCalled();
  });

  it('E31 "quiero hacer mi solicitud" (intención PRE_SOLICITUD) → enterPreSolicitud', async () => {
    await subject.run(textMsg('quiero hacer mi solicitud'));
    expectOnlyFlow(subject.m, 'enterPreSolicitud');
  });
});

describe('E32–E35 · intención general', () => {
  it('E32 "hola" (SALUDO) → menú principal', async () => {
    await subject.run(textMsg('hola'));
    expectMainMenu(subject.m);
  });

  it('E34 texto sin sentido (UNKNOWN) → "no te entendí" + menú', async () => {
    await subject.run(textMsg('asdkjaslkdj sin sentido'));
    expectTextReply(subject.m, UNKNOWN_REPLY);
    expectMainMenu(subject.m);
  });

  it('E35 "requisitos" → buildReply(REQUISITOS) + lastIntent (sin cambiar stage) + botones de siguiente paso', async () => {
    const { run, m } = subject;
    await run(textMsg('requisitos'));
    const buttons = [PRE_BUTTON, NEXT_STEP_FAQ, NAV_MENU_BUTTON];
    expectTextReply(m, buildReply('REQUISITOS'));
    expect(m.updateConversationState).toHaveBeenCalledTimes(1);
    expect(m.updateConversationState).toHaveBeenCalledWith(WAID, { lastIntent: 'REQUISITOS' });
    expect(m.sendButtons).toHaveBeenCalledWith(WAID, NEXT_STEP_BODY, buttons, SEND_OPTS);
    expect(m.saveOutgoingMessage).toHaveBeenCalledWith({
      waId: WAID, text: formatInteractive(NEXT_STEP_BODY, buttons), messageId: 'wamid-out-buttons', type: 'interactive'
    });
  });
});

describe('bandera PRE_SOLICITUD_ENABLED = "0" → ningún menú ofrece "Pre-solicitud ✅"', () => {
  it.each([
    ['menú principal', 'hola', 'Hola 👋 Soy el asistente de *TandaYa*.\n\n¿Qué necesitas el día de hoy?', [FAQ_BUTTON, CLIENTE_BUTTON]],
    ['retomar', 'retomar', 'Selecciona:', [NAV_MENU_BUTTON]],
    ['siguiente paso', 'requisitos', NEXT_STEP_BODY, [NEXT_STEP_FAQ, NAV_MENU_BUTTON]]
  ])('%s', async (_label, text, body, buttons) => {
    vi.stubEnv('PRE_SOLICITUD_ENABLED', '0');
    const { run, m } = await withConversation({});
    await run(textMsg(text));
    expect(m.sendButtons).toHaveBeenCalledWith(WAID, body, buttons, SEND_OPTS);
  });
});

// Fase 1c (WD 2026-11-11): reglas nuevas de E15, E17 y E19. Antes de 1c, estos esperados eran: "no soy cliente" →
// menú de cliente; "me regresaron el pago" → menú; "baja"/"bajar"/"trabaja"/"no suscribir" → NO_SUSCRITO + mensaje
// de baja; con asesor, wantsUnsubscribe: true.
describe('Fase 1c · baja por texto desactivada (E19 y escape de ASESOR)', () => {
  /** Ningún cambio de suscripción y ningún mensaje de baja. */
  function expectSubscriptionUntouched(m: IncomingSubject['m']): void {
    expect(m.updateConversationState).not.toHaveBeenCalledWith(WAID, expect.objectContaining({ subscriptionStatus: expect.any(String) }));
    expect(m.sendText).not.toHaveBeenCalledWith(WAID, UNSUBSCRIBE_REPLY, SEND_OPTS);
  }

  it.each(['quiero bajar mi pago', 'mi esposo trabaja', 'dame de baja', 'quiero darme de baja'])(
    'E19 %j → NO cambia subscriptionStatus; sigue la escalera y algo se responde',
    async (text) => {
      await subject.run(textMsg(text));
      expectSubscriptionUntouched(subject.m);
      expect(subject.m.sendText).toHaveBeenCalled();
    }
  );

  it('"quiero bajar mi pago" sigue a su intención normal (PAGOS) en vez de dar de baja', async () => {
    await subject.run(textMsg('quiero bajar mi pago'));
    expectTextReply(subject.m, buildReply('PAGOS'));
  });

  it('"no suscribir" → ni suscribe ni da de baja (wantsUnsubscribe sigue bloqueando la suscripción)', async () => {
    await subject.run(textMsg('no suscribir'));
    expectSubscriptionUntouched(subject.m);
    expect(subject.m.sendText).not.toHaveBeenCalledWith(WAID, '✅ Listo. Quedaste suscrito para recibir consejos semanales por WhatsApp.', SEND_OPTS);
  });

  it.each(['mi esposo trabaja', 'dame de baja'])('con asesor, %j llega al flujo de asesor con wantsUnsubscribe: false', async (text) => {
    const { run, m } = await withConversation({ stage: 'ASESOR' });
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg(text));
    expect(m.handleAsesorFlow).toHaveBeenCalledWith(expect.objectContaining({ wantsUnsubscribe: false, wantsSubscribe: false }));
  });
});

describe('Fase 1c · "no soy cliente" (E15)', () => {
  it.each(['no soy cliente', 'todavia no soy cliente', 'Aún no soy cliente'])('%j → NO abre el menú de cliente', async (text) => {
    await subject.run(textMsg(text));
    expect(subject.m.enterClienteMenu).not.toHaveBeenCalled();
  });

  it.each(['soy cliente', 'ya soy cliente'])('%j → sí abre el menú de cliente', async (text) => {
    await subject.run(textMsg(text));
    expectOnlyFlow(subject.m, 'enterClienteMenu');
  });
});

describe('Fase 1c · volver al menú solo con una orden de regresar (E17)', () => {
  it('"me regresaron el pago" → NO va al menú principal', async () => {
    await subject.run(textMsg('me regresaron el pago'));
    expect(subject.m.sendButtons).not.toHaveBeenCalledWith(WAID, expect.stringContaining('Soy el asistente de *TandaYa*'), expect.anything(), SEND_OPTS);
    expect(subject.m.updateConversationState).not.toHaveBeenCalledWith(WAID, expect.objectContaining({ stage: 'start' }));
  });

  it.each(['regresar', 'regresar al menú', 'Regresa al inicio', '0'])('%j → menú principal', async (text) => {
    await subject.run(textMsg(text));
    expectMainMenu(subject.m);
  });
});
