// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 3 de 3: TEXTO LIBRE e INTENCIONES (inventario
// E15–E35; antes webhookController.ts:466-673, desde spec-02 Fase 2 services/incomingSteps/keywords…intents.step.ts).
// Fija el comportamiento ACTUAL.
// Los describe "Fase 1c · …" fijan las reglas nuevas de E15 ("no soy cliente") y E17 ("regres"), decididas por WD el
// 2026-11-11 (spec-02 Fase 1c).
// spec-08 (WD 2026-12-03: se elimina la suscripción): los textos de suscripción y de baja (antes E19–E22) siguen la
// escalera como cualquier texto. Cambio declarado, EN ROJO hasta el paso del Implementador.
// E33 (intención FAQ_MENU) no tiene test: detectIntent nunca devuelve FAQ_MENU, así que hoy esa rama es inalcanzable.
// spec-12 (paso 1): se borró la pre-solicitud vieja (su botón del menú E24, su flujo E30, su intención forzada y su
// bandera). "Retomar" y "siguiente paso" ya no ofrecen "Pre-solicitud ✅". Grupo C: el menú principal tiene 3 botones
// ("Quiero un crédito" entra al flujo de prospectos) y la intención SOLICITUD reemplaza a la vieja (E30).
// spec-11: las 3 preguntas viejas (Engage) se reemplazan por el flujo de prospectos: E27 entra con enterProspectFlow
// y E28 (stage PROSPECTO) pasa cada mensaje a handleProspectFlow; el flujo en sí se prueba en prospect.*.flow.test.ts.
// Pieza bajo prueba real; aislados (WD 2026-11-11): whatsapp.service, media.service, context.service y flows/*.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno y colaboradores aislados: setup/escalera.setup.ts (proyecto vitest "escalera", spec-03c).
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { buildReply } from '../services/router.service.js';
import {
  expectMainMenu,
  expectOnlyFlow,
  expectTextReply,
  formatInteractive,
  interactiveMsg,
  loadSubject,
  NAV_MENU_BUTTON,
  SEND_OPTS,
  textMsg,
  UNKNOWN_REPLY,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { ConversationFixture, IncomingSubject, TestButton } from './helpers/incomingMessage.types.js';

const SLOTS = { numeroCredito: '000123' };
const USE_BUTTONS_REPLY = 'Para avanzar, usa los botones del menú.';
const NEXT_STEP_BODY = '¿Qué quieres hacer ahora?';
const NEXT_STEP_FAQ: TestButton = { id: 'MENU_FAQ', title: 'Preguntas 📌' };
let subject: IncomingSubject;

async function withConversation(extra: ConversationFixture): Promise<IncomingSubject> {
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: SLOTS, ...extra });
  return subject;
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await withConversation({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('E15–E18 · atajos de texto fuera del flujo de prospectos', () => {
  it('E15 "Soy cliente" → enterClienteMenu', async () => {
    await subject.run(textMsg('Soy cliente'));
    expect(subject.m.enterClienteMenu).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterClienteMenu');
  });

  it('E15 dentro del flujo de prospectos "soy cliente" NO abre el menú de cliente (lo ve su flujo)', async () => {
    const { run, m } = await withConversation({ stage: 'PROSPECTO' });
    m.handleProspectFlow.mockResolvedValue({ handled: true });
    await run(textMsg('soy cliente'));
    expectOnlyFlow(m, 'handleProspectFlow');
  });

  it('E16 "retomar" → texto (guardado) + botón "Selecciona:" [Menú] guardado como interactive', async () => {
    const { run, m } = subject;
    await run(textMsg('Retomar'));
    expectTextReply(m, '🙌 ¡Claro! Vamos a retomarlo.\n\nElige una opción:');
    expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: 'Selecciona:', buttons: [NAV_MENU_BUTTON], ...SEND_OPTS });
    expect(m.saveOutgoingMessage).toHaveBeenCalledWith({
      waId: WAID, text: formatInteractive('Selecciona:', [NAV_MENU_BUTTON]), messageId: 'wamid-out-buttons', type: 'interactive'
    });
  });

  it.each(['0', 'regresar', 'Menú', 'MENU'])('E17/E18 %j → menú principal', async (text) => {
    await subject.run(textMsg(text));
    expectMainMenu(subject.m);
  });
});

// spec-08: antes E19–E22 (suscripción y baja por texto). Ninguna intención de detectIntent coincide con estos textos,
// así que con stage "start" caen en "no te entendí" + menú (E34), sin tocar la suscripción.
describe('spec-08 · los textos de suscripción y baja siguen la escalera como cualquier texto', () => {
  it.each([
    'quiero suscribirme',
    'suscribir',
    'sí, suscribirme',
    'no me suscriban',
    'no suscribir',
    'dame de baja',
    'quiero darme de baja',
    'mi esposo trabaja'
  ])('%j → "no te entendí" + menú, sin escribir subscriptionStatus', async (text) => {
    await subject.run(textMsg(text));
    expect(subject.m.updateConversationState).not.toHaveBeenCalledWith({ waId: WAID, patch: expect.objectContaining({ subscriptionStatus: expect.any(String) }) });
    expectTextReply(subject.m, UNKNOWN_REPLY);
    expectMainMenu(subject.m);
  });

  it('"quiero bajar mi pago" sigue a su intención normal (PAGOS)', async () => {
    await subject.run(textMsg('quiero bajar mi pago'));
    expectTextReply(subject.m, buildReply({ intent: 'PAGOS' }));
  });

  it.each(['mi esposo trabaja', 'dame de baja', 'quiero suscribirme'])('con asesor, %j llega al flujo de asesor sin señales de suscripción', async (text) => {
    const { run, m } = await withConversation({ stage: 'ASESOR' });
    m.handleQueueEscapes.mockReturnValue({ handled: true });
    await run(textMsg(text));
    expect(m.handleQueueEscapes).toHaveBeenCalledTimes(1);
    const [asesorInput] = m.handleQueueEscapes.mock.calls[0] ?? [];
    expect(asesorInput).not.toHaveProperty('wantsSubscribe');
    expect(asesorInput).not.toHaveProperty('wantsUnsubscribe');
    expect(asesorInput).not.toHaveProperty('unsubscribeReply');
  });
});

describe('E23–E27 · botones del menú, números, "solo…" y entrada al flujo de prospectos', () => {
  it('E23 MENU_FAQ → sendFaqMenu página 1', async () => {
    await subject.run(interactiveMsg('MENU_FAQ', 'Tengo dudas 📌'));
    expect(subject.m.sendFaqMenu).toHaveBeenCalledWith({ waId: WAID, page: 1, opts: SEND_OPTS });
    expectOnlyFlow(subject.m, 'sendFaqMenu');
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

  it.each(['APLICO', 'quiero información', 'mas informacion', 'Informacion'])('E27 %j → enterProspectFlow', async (text) => {
    await subject.run(textMsg(text));
    expect(subject.m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterProspectFlow');
  });

  // spec-12 grupo C: el tercer botón del menú principal entra a la bienvenida del flujo de prospectos.
  it('E27 botón "Quiero un crédito" (MENU_CREDITO) → enterProspectFlow, sin "no te entendí"', async () => {
    await subject.run(interactiveMsg('MENU_CREDITO', 'Quiero un crédito'));
    expect(subject.m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterProspectFlow');
    expect(subject.m.sendText).not.toHaveBeenCalled();
  });
});

// spec-56 E2: desde su menú de cliente (la oferta a quien ya no tiene crédito activo) "Quiero un crédito" no lo
// atiende el flujo de cliente ({ handled: false }) y entra al prospecto como desde el menú principal.
describe('spec-56 E2 · "Quiero un crédito" desde el menú de cliente', () => {
  it('CLIENTE:menu + MENU_CREDITO → el flujo de cliente lo deja pasar → enterProspectFlow, sin "no te entendí"', async () => {
    const { run, m } = await withConversation({ stage: 'CLIENTE:menu' });
    m.handleClienteFlow.mockResolvedValue({ handled: false });
    await run(interactiveMsg('MENU_CREDITO', 'Quiero un crédito'));
    expect([m.handleClienteFlow.mock.calls.length, m.enterProspectFlow.mock.calls]).toStrictEqual([1, [[{ waId: WAID, opts: SEND_OPTS }]]]);
    expect(m.sendText).not.toHaveBeenCalled();
  });
});

describe('E28–E29 · flujo de prospectos y asesor', () => {
  it('E28 stage PROSPECTO: números van a handleProspectFlow (no a E25); goToMainMenu → menú', async () => {
    const { run, m } = await withConversation({ stage: 'PROSPECTO' });
    m.handleProspectFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
    await run(textMsg('8000'));
    expect(m.handleProspectFlow).toHaveBeenCalledWith({
      waId: WAID, opts: SEND_OPTS, reply: { type: 'text', text: '8000', buttonId: undefined }
    });
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expectMainMenu(m);
  });

  it('E28 stage PROSPECTO + botón de lista → handleProspectFlow con el id del botón; atendido → nada más', async () => {
    const { run, m } = await withConversation({ stage: 'PROSPECTO' });
    m.handleProspectFlow.mockResolvedValue({ handled: true });
    await run(interactiveMsg('PRS_TERM_8', '8 semanas'));
    expect(m.handleProspectFlow).toHaveBeenCalledWith({
      waId: WAID, opts: SEND_OPTS, reply: { type: 'interactive', text: '8 semanas', buttonId: 'PRS_TERM_8' }
    });
    expectOnlyFlow(m, 'handleProspectFlow');
  });

  // spec-14 A4 "alcance final aprobado" (WD 2026-12-07): cualquiera puede pedir atención personalizada (reemplaza el
  // punto 3 de spec-11, que la limitaba a clientes registrados). La frase, sola, dentro del mensaje o con saludo.
  it.each([
    { text: 'atención personalizada', cliente: true },
    { text: 'Quiero atención personalizada', cliente: true },
    { text: 'hola, quiero atención personalizada', cliente: true },
    { text: 'atención personalizada', cliente: false },
    { text: 'hola, quiero atención personalizada', cliente: false }
  ])('E29 $text (cliente: $cliente) → enterAttention, sin flujo de prospectos', async ({ text, cliente }) => {
    const { run, m } = subject;
    if (cliente) m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
    await run(textMsg(text));
    expect(m.enterAttention).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expectOnlyFlow(m, 'enterAttention');
  });

  // spec-14 A4: ya no piden una persona; antes de A4 (línea base) un cliente con estos textos pasaba con el asesor.
  it.each(['quiero hablar con un asesor', 'necesito un humano', 'persona', 'soporte', 'atención'])(
    '%j de un cliente registrado → ya no pasa con el asesor: "no te entendí" + menú',
    async (text) => {
      const { run, m } = subject;
      m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
      await run(textMsg(text));
      expect(m.enterAttention).not.toHaveBeenCalled();
      expectTextReply(m, UNKNOWN_REPLY);
      expectMainMenu(m);
    }
  );
});

// spec-12 grupo C (WD): la intención SOLICITUD ("solicitud", "pre solicitud", "verificación"…) reemplaza a la de la
// pre-solicitud vieja. Un no cliente entra a la bienvenida del flujo de prospectos; un cliente registrado va al menú
// principal. Ya no se manda el texto viejo (fotos, INE, ubicación).
describe('E30 · intención SOLICITUD', () => {
  it.each(['quiero hacer mi solicitud', 'pre solicitud', 'verificacion'])('%j de un teléfono que no es cliente → bienvenida del flujo de prospectos', async (text) => {
    const { run, m } = subject;
    await run(textMsg(text));
    expect(m.findClienteCreditoByWaId).toHaveBeenCalledWith({ waId: WAID });
    expect(m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterProspectFlow');
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it.each(['quiero hacer mi solicitud', 'verificacion'])('%j de un cliente registrado → menú principal, sin flujo de prospectos', async (text) => {
    const { run, m } = subject;
    m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
    await run(textMsg(text));
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expect(m.sendText).not.toHaveBeenCalled();
    expectMainMenu(m);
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
    const buttons = [NEXT_STEP_FAQ, NAV_MENU_BUTTON];
    expectTextReply(m, buildReply({ intent: 'REQUISITOS' }));
    expect(m.updateConversationState).toHaveBeenCalledTimes(1);
    expect(m.updateConversationState).toHaveBeenCalledWith({ waId: WAID, patch: { lastIntent: 'REQUISITOS' } });
    expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: NEXT_STEP_BODY, buttons, ...SEND_OPTS });
    expect(m.saveOutgoingMessage).toHaveBeenCalledWith({
      waId: WAID, text: formatInteractive(NEXT_STEP_BODY, buttons), messageId: 'wamid-out-buttons', type: 'interactive'
    });
  });
});

// Fase 1c (WD 2026-11-11): reglas nuevas de E15 y E17. Antes de 1c, estos esperados eran: "no soy cliente" → menú de
// cliente; "me regresaron el pago" → menú. (El bloque de E19, baja por texto, salió en spec-08: sus casos están en
// "spec-08 · los textos de suscripción y baja siguen la escalera".)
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
    expect(subject.m.sendButtons).not.toHaveBeenCalledWith({ to: WAID, bodyText: expect.stringContaining('Soy el asistente de *TandaYa*'), buttons: expect.anything(), ...SEND_OPTS });
    expect(subject.m.updateConversationState).not.toHaveBeenCalledWith({ waId: WAID, patch: expect.objectContaining({ stage: 'start' }) });
  });

  // Fase 2b: el menú debe salir por la orden de regresar (E17), no por la rama de "no entendí" (E35).
  it.each(['regresar', 'regresar al menú', 'Regresa al inicio', '0', 'regresa al menú', 'regresar a menú'])('%j → menú principal (sin "no te entendí")', async (text) => {
    await subject.run(textMsg(text));
    expectMainMenu(subject.m);
    expect(subject.m.sendText).not.toHaveBeenCalledWith({ to: WAID, text: UNKNOWN_REPLY, ...SEND_OPTS });
  });
});
