// La IA antes del "no te entendí" en la escalera (spec-23). Frontera falsa: setup/escalera.setup.ts; la IA
// (`routeUnknownText`) se simula: nunca se llama a la API real. Esperados desde spec-23:
// - "Lista de destinos" y "Aprobado por WD para construir": solo se consulta donde hoy sale "no te entendí" (fuera de un
//   flujo, con texto); cada destino ejecuta lo que YA existe (§6): QUIERO_CREDITO → askedToApply ("Precisiones" (a));
//   los informativos → la misma respuesta que su intención (COMO_FUNCIONA = EXPLICACION); DATOS_PAGO y YA_PAGUE → lo
//   mismo que su botón (handlePilotoPaymentButton, "Inventario de construcción" 2); ATENCION → enterAttention; SALUDO →
//   el menú; NO_SE (y error, timeout o tope, que el service convierte en NO_SE) → el "no te entendí" de siempre.
// - "Precisiones" (c): un destino real reinicia el contador de "no te entendí"; NO_SE suma como hoy.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildReply } from '../services/router.service.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import {
  expectMainMenu,
  expectOnlyFlow,
  expectTextReply,
  imageMsg,
  loadSubject,
  NAV_MENU_BUTTON,
  SEND_OPTS,
  textMsg,
  UNKNOWN_REPLY,
  WAID
} from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject, TestButton } from './helpers/incomingMessage.types.js';

const NEXT_STEP_BODY = '¿Qué quieres hacer ahora?';
const NEXT_STEP_FAQ: TestButton = { id: 'MENU_FAQ', title: 'Preguntas 📌' };
/** Un texto que las reglas de hoy no entienden (E34). */
const UNCLEAR = 'oiga y eso como se come';
let subject: IncomingSubject;

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cuándo se consulta a la IA', () => {
  it('texto que las reglas no entienden, fuera de un flujo → se le pregunta a la IA con el waId y el texto', async () => {
    const { run, m } = subject;
    await run(textMsg(UNCLEAR));
    expect(m.routeUnknownText).toHaveBeenCalledWith({ waId: WAID, text: UNCLEAR });
  });

  it.each([['"requisitos" (lo entiende la regla)', 'requisitos'], ['"hola" (saludo)', 'hola']])('%s → no se consulta a la IA', async (_label, text) => {
    const { run, m } = subject;
    await run(textMsg(text));
    expect(m.routeUnknownText).not.toHaveBeenCalled();
  });

  it('una foto sin caption fuera de un flujo → el "no te entendí" de siempre, sin consultar a la IA', async () => {
    const { run, m } = subject;
    m.registerUnknownMessage.mockResolvedValue(1);
    await run(imageMsg({ id: 'media-1' }));
    expect(m.routeUnknownText).not.toHaveBeenCalled();
  });
});

describe('cada destino → su acción de siempre', () => {
  it.each([
    ['REQUISITOS', 'REQUISITOS'],
    ['MONTOS_PLAZOS', 'MONTOS_PLAZOS'],
    ['COMO_FUNCIONA', 'EXPLICACION'],
    ['CONFIANZA', 'CONFIANZA'],
    ['HORARIOS', 'HORARIOS'],
    ['SUCURSAL', 'SUCURSAL']
  ] as const)('%s → la respuesta de la intención %s, lastIntent y los botones de siguiente paso; reinicia el contador', async (route, intent) => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue(route);
    await run(textMsg(UNCLEAR));
    expectTextReply(m, buildReply({ intent }));
    expect(m.updateConversationState).toHaveBeenCalledWith({ waId: WAID, patch: { lastIntent: intent } });
    expect(m.sendButtons).toHaveBeenCalledWith({ to: WAID, bodyText: NEXT_STEP_BODY, buttons: [NEXT_STEP_FAQ, NAV_MENU_BUTTON], ...SEND_OPTS });
    expect(m.registerUnknownMessage).not.toHaveBeenCalled();
    expect(m.resetUnknownCount).toHaveBeenCalledWith({ waId: WAID });
  });

  it.each(['DATOS_PAGO', 'YA_PAGUE'] as const)('%s → lo mismo que el botón de pago (handlePilotoPaymentButton)', async (route) => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue(route);
    await run(textMsg(UNCLEAR));
    expect(m.handlePilotoPaymentButton).toHaveBeenCalledWith({ waId: WAID, button: route, stage: 'start', slots: {}, ...SEND_OPTS });
    expectOnlyFlow(m, 'handlePilotoPaymentButton');
    expect(m.resetUnknownCount).toHaveBeenCalledWith({ waId: WAID });
  });

  it('ATENCION → enterAttention', async () => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue('ATENCION');
    await run(textMsg(UNCLEAR));
    expect(m.enterAttention).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expectOnlyFlow(m, 'enterAttention');
  });

  it('SALUDO → el menú principal, sin "no te entendí"', async () => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue('SALUDO');
    await run(textMsg(UNCLEAR));
    expectMainMenu(m);
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it('QUIERO_CREDITO de quien no es cliente → la bienvenida del flujo de prospectos', async () => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue('QUIERO_CREDITO');
    await run(textMsg(UNCLEAR));
    expect(m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterProspectFlow');
  });

  it('QUIERO_CREDITO de un cliente registrado → el menú principal, sin prospectos (como E30)', async () => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue('QUIERO_CREDITO');
    m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
    await run(textMsg(UNCLEAR));
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expectMainMenu(m);
  });

  it.each([1, 3])('NO_SE (también error, timeout o tope) → el "no te entendí" de siempre y suma al contador (%i.º)', async (count) => {
    const { run, m } = subject;
    m.routeUnknownText.mockResolvedValue('NO_SE');
    m.registerUnknownMessage.mockResolvedValue(count);
    await run(textMsg(UNCLEAR));
    expect(m.registerUnknownMessage).toHaveBeenCalledWith({ waId: WAID });
    if (count === 3) expect(m.sendUnknownEscalation).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    else expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: UNKNOWN_REPLY, ...SEND_OPTS }]]);
  });
});
