// Caracterización de processIncomingMessage (spec-02 Fase 1b), parte 2 de 3: la ESCALERA de botones y stages
// (inventario E1–E14; antes webhookController.ts:298-464, desde spec-02 Fase 2 services/incomingSteps/), incluido su ORDEN (p.ej. un botón de plantilla del piloto se
// atiende aunque la conversación esté con un asesor). Fija el comportamiento ACTUAL.
// Pieza bajo prueba real; aislados (WD 2026-11-11): whatsapp.service, media.service, context.service y flows/*,
// conservando sus exports puros. Ver helpers/incomingMessageFixtures.ts.
// spec-08 (WD 2026-12-03, cambios declarados, EN ROJO hasta el paso del Implementador): el botón viejo "Recibir consejo"
// (antes E2) ya no tiene regla propia → respuesta genérica + menú; el flujo de asesor (E7) ya no recibe las señales de
// suscripción.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno y colaboradores aislados: setup/escalera.setup.ts (proyecto vitest "escalera", spec-03c).
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { PILOTO_HOOK_BUTTON, PILOTO_SEND_RECEIPT_BUTTON, PILOTO_PAYMENT_BUTTONS, PILOTO_STREAK_BUTTON } from '../shared/pilotoTemplates.constants.js';
import {
  expectMainMenu,
  expectOnlyFlow,
  expectTextReply,
  documentMsg,
  imageMsg,
  interactiveMsg,
  loadSubject,
  SEND_OPTS,
  templateButtonMsg,
  textMsg,
  UNKNOWN_REPLY,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { ConversationFixture, IncomingSubject } from './helpers/incomingMessage.types.js';

const SLOTS = { numeroCredito: '000123' };
const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

/** Carga con una conversación en `stage` (y slots de ejemplo). */
async function withStage(stage: string, extra: ConversationFixture = {}): Promise<IncomingSubject> {
  subject = await loadSubject(incomingMocks, { stage, lastIntent: '', slots: SLOTS, ...extra });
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

// spec-08 (decisión 2 de WD) y spec-12 (paso 1): los botones de mensajes viejos ya no tienen regla propia (el "Recibir
// consejo" del consejo semanal, antes E2, y el "Regresar" de la solicitud vieja, antes E1): siguen la escalera como
// cualquier botón. "Recibir consejo" termina en "no te entendí" + menú; "Regresar" lo toma E17 (orden de regresar) y
// manda el menú sin "no te entendí".
describe('botones de mensajes viejos', () => {
  it.each([
    ['botón de plantilla "Recibir consejo"', templateButtonMsg('Recibir consejo')],
    ['interactivo con id RECIBIR_CONSEJO', interactiveMsg('RECIBIR_CONSEJO', 'Ver consejo')],
    ['interactivo con un id que ningún paso conoce', interactiveMsg('COMPROBANTE_RECHAZADO_ATENCION', 'Ver')]
  ])('%s → "no te entendí" + menú', async (_label, msg) => {
    const { run, m } = subject;
    await run(msg);
    expectTextReply(m, UNKNOWN_REPLY);
    expectMainMenu(m);
  });

  // Un botón de otro id titulado "Atención personalizada" lo sigue tomando la frase (pregunta nombre y motivo).
  it('interactivo de otro id titulado "Atención personalizada" → enterAttention por su título; sin "no te entendí"', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('COMPROBANTE_RECHAZADO_ATENCION', 'Atención personalizada'));
    expect(m.enterAttention).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expect(m.enterAttentionForRejectedProof).not.toHaveBeenCalled();
    expect(m.sendText).not.toHaveBeenCalled();
  });

  // spec-19 "Precisiones": el botón del aviso de rechazo se reconoce por su id (PROOF_REJECTED:<proofId>), ANTES de la
  // frase, aunque su título coincida; entra directo (sin nombre ni motivo). Un prefijo sin id → sin comprobante.
  it.each([
    ['PROOF_REJECTED:64b7f0c2a1b2c3d4e5f60801', 'Atención personal', '64b7f0c2a1b2c3d4e5f60801'],
    ['PROOF_REJECTED:64b7f0c2a1b2c3d4e5f60801', 'Atención personalizada', '64b7f0c2a1b2c3d4e5f60801'],
    ['PROOF_REJECTED:', 'Atención personal', '']
  ])('botón %j (título %j) → entra directo con el comprobante %j; nunca por la frase', async (id, title, proofId) => {
    const { run, m } = subject;
    await run(interactiveMsg(id, title));
    expect(m.enterAttentionForRejectedProof).toHaveBeenCalledWith({ waId: WAID, proofId, sendOptions: SEND_OPTS });
    expect(m.enterAttention).not.toHaveBeenCalled();
  });

  it('interactivo "Regresar" de la solicitud vieja (PV_REGRESAR) → E17: solo el menú principal', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('PV_REGRESAR', 'Regresar'));
    expect(m.sendText).not.toHaveBeenCalled();
    expectMainMenu(m);
  });
});

describe('E3–E6 · botones del piloto (van ANTES de asesor y de cualquier stage)', () => {
  it.each(Object.entries(PILOTO_PAYMENT_BUTTONS))('E3 botón de plantilla %s ("%s") → handlePilotoPaymentButton', async (boton, text) => {
    const { run, m } = subject;
    await run(templateButtonMsg(text));
    // spec-05 E2: el flow recibe el stage (rareza #14: con un comprobante en revisión no abre otro).
    expect(m.handlePilotoPaymentButton).toHaveBeenCalledWith({ waId: WAID, button: boton, stage: 'start', slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'handlePilotoPaymentButton');
  });

  it('E3 aunque la conversación esté en ASESOR: se atiende el botón y el flujo de asesor ni se consulta', async () => {
    const { run, m } = await withStage('ASESOR');
    await run(templateButtonMsg(PILOTO_PAYMENT_BUTTONS.YA_PAGUE));
    expect(m.handlePilotoPaymentButton).toHaveBeenCalledTimes(1);
    expect(m.handleQueueEscapes).not.toHaveBeenCalled();
  });

  it('E3 interactivo "🧾 Mandar comprobante" equivale a YA_PAGUE', async () => {
    const { run, m } = subject;
    await run(interactiveMsg(PILOTO_SEND_RECEIPT_BUTTON.id, PILOTO_SEND_RECEIPT_BUTTON.title));
    expect(m.handlePilotoPaymentButton).toHaveBeenCalledWith({ waId: WAID, button: 'YA_PAGUE', stage: 'start', slots: SLOTS, ...SEND_OPTS });
  });

  it('E4 botón "¿Para qué sirve mi racha?" → explainStreak', async () => {
    const { run, m } = subject;
    await run(templateButtonMsg(PILOTO_STREAK_BUTTON));
    expect(m.explainStreak).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'explainStreak');
  });

  // spec-12 ronda 5c: el grupo 1 va antes que todo, aunque la conversación esté con un asesor (spec-02-inventario:10).
  it('E4 aunque la conversación esté en ASESOR: explica la racha y el flujo de asesor ni se consulta', async () => {
    const { run, m } = await withStage('ASESOR');
    await run(templateButtonMsg(PILOTO_STREAK_BUTTON));
    expect(m.explainStreak).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expect(m.handleQueueEscapes).not.toHaveBeenCalled();
  });

  it('E5 PDF descargado de cliente ligado → receiveLinkedReceipt como documento con su tipo y termina', async () => {
    const { run, m } = subject;
    m.receiveLinkedReceipt.mockResolvedValue(true);
    await run(documentMsg({ id: 'doc-1', filename: 'comprobante.pdf', mime_type: 'application/pdf' }));
    expect(m.receiveLinkedReceipt).toHaveBeenCalledWith({
      waId: WAID, stage: 'start', type: 'document', mediaUrl: expect.stringContaining('/uploads/'), mimeType: 'application/pdf', slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'receiveLinkedReceipt');
  });

  it('E5 foto descargada de cliente ligado → receiveLinkedReceipt y termina', async () => {
    const { run, m } = subject;
    m.receiveLinkedReceipt.mockResolvedValue(true);
    await run(imageMsg({ id: 'img-1', mime_type: 'image/jpeg' }));
    expect(m.receiveLinkedReceipt).toHaveBeenCalledWith({
      // spec-05 E2: el flow recibe el stage (rareza #15: con un asesor no aplica).
      waId: WAID, stage: 'start', type: 'image', mediaUrl: `/uploads/${WAID}-${NOW}-img-1.jpeg`, mimeType: 'image/jpeg', slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'receiveLinkedReceipt');
  });

  it('E5 cliente NO ligado (devuelve false) → sigue la escalera (sin texto: "no te entendí" + menú)', async () => {
    const { run, m } = subject;
    await run(imageMsg({ id: 'img-2', mime_type: 'image/jpeg' }));
    expect(m.receiveLinkedReceipt).toHaveBeenCalledTimes(1);
    expectTextReply(m, UNKNOWN_REPLY);
    expectMainMenu(m);
  });

  // spec-12: en el flujo de prospectos la foto es de la solicitud (fotos del negocio o comprobante de domicilio).
  it.each(['PROSPECTO', 'CLIENTE:comprobante_pendiente'])('E5 en stage %s la foto NO se toma como comprobante de pago', async (stage) => {
    const { run, m } = await withStage(stage);
    await run(imageMsg({ id: 'img-3', mime_type: 'image/jpeg' }));
    expect(m.receiveLinkedReceipt).not.toHaveBeenCalled();
  });

  it('E5 foto sin descargar (Meta no dio URL) → no se consulta el comprobante', async () => {
    const { run, m } = subject;
    m.getMediaUrl.mockResolvedValue(null);
    await run(imageMsg({ id: 'img-4', mime_type: 'image/jpeg' }));
    expect(m.receiveLinkedReceipt).not.toHaveBeenCalled();
  });

  it('E6 botón del gancho → enterRenewal TEMPLATE', async () => {
    const { run, m } = subject;
    await run(templateButtonMsg(PILOTO_HOOK_BUTTON));
    expect(m.enterRenewal).toHaveBeenCalledWith({ waId: WAID, entry: 'TEMPLATE', slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'enterRenewal');
  });
});

describe('E7 · stage ASESOR', () => {
  it('pasa al flujo de asesor solo el texto, el botón y el exitCandidate', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleQueueEscapes.mockReturnValue({ handled: true });
    await run(textMsg('Hola'));
    // spec-12 (paso 1): sin teléfono ni número del negocio; el flujo de asesor no manda nada por su cuenta.
    expect(m.handleQueueEscapes).toHaveBeenCalledWith({ text: 'Hola', interactiveBtnId: undefined, exitCandidate: 'hola' });
    expectOnlyFlow(m, 'handleQueueEscapes');
  });

  it('goToMainMenu → menú principal', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleQueueEscapes.mockReturnValue({ handled: true, goToMainMenu: true });
    await run(textMsg('menu'));
    expectMainMenu(m);
  });

  it('goToFaqMenu → sendFaqMenu página 1', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleQueueEscapes.mockReturnValue({ handled: true, goToFaqMenu: true });
    await run(textMsg('dudas'));
    expect(m.sendFaqMenu).toHaveBeenCalledWith({ waId: WAID, page: 1, opts: SEND_OPTS });
  });

  // spec-14 A4a (WD 2026-12-07): en espera, fuera de los escapes de menú y FAQ el bot se queda callado; ya no hay
  // "no atendido" que siga la escalera (antes el flujo de asesor podía no atenderlo).
  it('en espera (QUEUED), cualquier otro mensaje → calla: no responde ni pasa a otro flujo', async () => {
    const { run, m } = await withStage('ASESOR', { attention: { status: 'QUEUED' } });
    await run(textMsg('ya pagué?'));
    expect(m.handleQueueEscapes).toHaveBeenCalledTimes(1);
    expectOnlyFlow(m, 'handleQueueEscapes');
    expect(m.sendText).not.toHaveBeenCalled();
    expect(m.sendButtons).not.toHaveBeenCalled();
  });

  // spec-14 A4a "1.- atencion personal, 2.- B, 3.- …" (WD): mientras escribe su motivo, todo texto se suma, también
  // "hola" y "menú"; solo "Es todo ✅" cambia el estado. Eso lo decide writeAttentionReason (attention.flow.test).
  it.each(['hola', 'menú', 'ATTENTION_DONE'])('escribiendo su motivo (WRITING), %j → writeAttentionReason; no hay escapes', async (input) => {
    const { run, m } = await withStage('ASESOR', { attention: { status: 'WRITING' } });
    await run(input === 'ATTENTION_DONE' ? interactiveMsg('ATTENTION_DONE', 'Es todo ✅') : textMsg(input));
    expect(m.writeAttentionReason).toHaveBeenCalledTimes(1);
    expectOnlyFlow(m, 'writeAttentionReason');
    expect(m.handleQueueEscapes).not.toHaveBeenCalled();
  });

  // spec-14 A4a punto 4 (salida a las 24 h): al llegar el mensaje, si la conversación ya venció en la cola sale primero
  // (atómico, releaseExpiredAttention) y el mensaje sigue la escalera normal; si no venció, la cola como siempre.
  it('venció en la cola y escribe "hola" → sale de la cola y el saludo lleva al menú principal (sin escapes de la cola)', async () => {
    const { run, m } = await withStage('ASESOR', { attention: { status: 'QUEUED' } });
    m.releaseExpiredAttention.mockResolvedValue(true);
    await run(textMsg('hola'));
    expect(m.releaseExpiredAttention).toHaveBeenCalledWith({ waId: WAID });
    expect(m.handleQueueEscapes).not.toHaveBeenCalled();
    expectMainMenu(m);
  });

  it('venció en la cola y escribe "atención personalizada" → empieza una solicitud nueva', async () => {
    const { run, m } = await withStage('ASESOR', { attention: { status: 'QUEUED' } });
    m.releaseExpiredAttention.mockResolvedValue(true);
    await run(textMsg('atención personalizada'));
    expect(m.enterAttention).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expectOnlyFlow(m, 'enterAttention');
  });

  it('no ha vencido → la cola como siempre (se pregunta primero si venció)', async () => {
    const { run, m } = await withStage('ASESOR', { attention: { status: 'QUEUED' } });
    await run(textMsg('¿ya me van a contestar?'));
    expect(m.releaseExpiredAttention).toHaveBeenCalledWith({ waId: WAID });
    expectOnlyFlow(m, 'handleQueueEscapes');
  });

  it('"renovar" escrito con asesor → lo ve el asesor (la entrada por texto va DESPUÉS de ASESOR)', async () => {
    const { run, m } = await withStage('ASESOR');
    m.handleQueueEscapes.mockReturnValue({ handled: true });
    await run(textMsg('renovar'));
    expect(m.enterRenewal).not.toHaveBeenCalled();
  });
});

describe('E8–E11 · botones de navegación, cliente y "renovar"', () => {
  it('E8 NAV_MENU → menú principal completo (estado reiniciado, 3 botones con "Quiero un crédito", guardado)', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('NAV_MENU', 'Menú'));
    expectMainMenu(m);
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it('E9 NAV_FAQ → sendFaqMenu página 1', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('NAV_FAQ', 'Preguntas'));
    expect(m.sendFaqMenu).toHaveBeenCalledWith({ waId: WAID, page: 1, opts: SEND_OPTS });
    expectOnlyFlow(m, 'sendFaqMenu');
  });

  it('E10 CLIENTE_SOY → enterClienteMenu', async () => {
    const { run, m } = subject;
    await run(interactiveMsg('CLIENTE_SOY', '👤 Soy cliente'));
    expect(m.enterClienteMenu).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterClienteMenu');
  });

  it('E11 texto "  Renovar " → enterRenewal TEXT', async () => {
    const { run, m } = subject;
    await run(textMsg('  Renovar '));
    expect(m.enterRenewal).toHaveBeenCalledWith({ waId: WAID, entry: 'TEXT', slots: SLOTS, ...SEND_OPTS });
    expectOnlyFlow(m, 'enterRenewal');
  });
});

describe('E12–E14 · stages con flujo propio', () => {
  it('E12 RENOVACION:* → handleRenewalFlow con stage/type/text/botón/slots; handled → termina', async () => {
    const { run, m } = await withStage('RENOVACION:monto');
    m.handleRenewalFlow.mockResolvedValue({ handled: true });
    await run(textMsg('5000'));
    expect(m.handleRenewalFlow).toHaveBeenCalledWith({
      waId: WAID, stage: 'RENOVACION:monto', type: 'text', text: '5000', interactiveBtnId: undefined, slots: SLOTS, ...SEND_OPTS
    });
    expectOnlyFlow(m, 'handleRenewalFlow');
  });

  it('E12 goToMainMenu → menú principal', async () => {
    const { run, m } = await withStage('RENOVACION:plazo');
    m.handleRenewalFlow.mockResolvedValue({ handled: true, goToMainMenu: true });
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
