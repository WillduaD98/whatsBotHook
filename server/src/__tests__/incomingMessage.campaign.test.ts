// Palabras de campaña en processIncomingMessage (spec-03 tarea 0, spec-06 tarea 0b): las palabras ACTIVAS del catálogo
// de BD (por defecto, las 4 sembradas: SURTIR / APLICAR / ASESOR / APLICO; mensaje exacto) entran al flujo de prospectos
// (enterProspectFlow, E27; spec-11 reemplaza las 3 preguntas de Engage) y se registra con qué palabra llegó el prospecto
// (recordCampaignTouch), aunque esté a media conversación. Registrar no puede tumbar la respuesta: si falla, se
// loguea un warn sin teléfono ni texto y el bot sigue. Mismo harness que incomingMessage.text.test.ts (aislados:
// whatsapp.service, media.service, context.service, flows/* y campaignTouch.service, que escribe en BD).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Entorno y colaboradores aislados: setup/escalera.setup.ts (proyecto vitest "escalera", spec-03c).
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectNoOtherFlow, expectOnlyFlow, loadSubject, MESSAGE_ID, SEND_OPTS, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type { ConversationFixture, IncomingSubject } from './helpers/incomingMessage.types.js';

const SLOTS = { numeroCredito: '000123' };
let subject: IncomingSubject;
let stderrLines: string[] = [];

async function withConversation(extra: ConversationFixture): Promise<IncomingSubject> {
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: SLOTS, ...extra });
  return subject;
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  // El logger escribe en stderr (warn/error): se captura para revisar que el warn no lleve teléfono ni texto.
  stderrLines = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stderrLines.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
    return true;
  });
  await withConversation({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('spec-03/spec-11 · palabra de campaña → flujo de prospectos + registro', () => {
  it.each([
    ['SURTIR', 'SURTIR'], ['Surtir!', 'SURTIR'], ['APLICAR', 'APLICAR'], [' aplicar ', 'APLICAR'],
    ['ASESOR', 'ASESOR'], ['Asesor', 'ASESOR'], ['Aplico', 'APLICO'], ['APLICO.', 'APLICO']
  ])('%j (teléfono que no es de cliente) → enterProspectFlow y registra %j', async (text, keyword) => {
    await subject.run(textMsg(text));
    expect(subject.m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterProspectFlow');
    expect(subject.m.recordCampaignTouch).toHaveBeenCalledTimes(1);
    expect(subject.m.recordCampaignTouch).toHaveBeenCalledWith({ waId: WAID, keyword });
  });

  it('"quiero hablar con un asesor" (frase, no la palabra sola) de un cliente → atención humana y no registra', async () => {
    subject.m.findClienteCreditoByWaId.mockResolvedValue({ waId: WAID });
    await subject.run(textMsg('quiero hablar con un asesor'));
    expect(subject.m.enterAsesor).toHaveBeenCalledWith({ waId: WAID, sendOptions: SEND_OPTS });
    expectOnlyFlow(subject.m, 'enterAsesor');
    expect(subject.m.recordCampaignTouch).not.toHaveBeenCalled();
  });

  it.each(['quiero información', 'mas informacion'])('%j → entra al flujo de prospectos, pero NO se registra como campaña', async (text) => {
    await subject.run(textMsg(text));
    expectOnlyFlow(subject.m, 'enterProspectFlow');
    expect(subject.m.recordCampaignTouch).not.toHaveBeenCalled();
  });
});

// spec-11 "Palabra ASESOR y paso con una persona" (WD, versión final): ASESOR es SOLO palabra de campaña, igual que
// SURTIR o APLICAR, para todos: nunca pasa con una persona ni depende de si el teléfono es de un cliente.
describe('spec-11 · ASESOR es solo palabra de campaña: flujo de prospectos para todos', () => {
  it.each([
    { label: 'cliente registrado', cliente: { waId: WAID } },
    { label: 'teléfono que no es cliente', cliente: null }
  ])('"ASESOR" de un $label → enterProspectFlow y registra la palabra; nunca enterAsesor', async ({ cliente }) => {
    const { run, m } = subject;
    m.findClienteCreditoByWaId.mockResolvedValue(cliente);
    await run(textMsg('ASESOR'));
    expect(m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterProspectFlow');
    expect(m.enterAsesor).not.toHaveBeenCalled();
    expect(m.recordCampaignTouch).toHaveBeenCalledWith({ waId: WAID, keyword: 'ASESOR' });
  });
});

// spec-11 (WD): un solo flujo activo por conversación.
describe('spec-11 · un solo flujo activo: la palabra de campaña no abre prospectos encima de otro flujo', () => {
  it('mientras una persona atiende (stage ASESOR), "SURTIR" no abre el flujo de prospectos: lo ve el asesor', async () => {
    const { run, m } = await withConversation({ stage: 'ASESOR', lastIntent: 'ASESOR' });
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg('SURTIR'));
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expectOnlyFlow(m, 'handleAsesorFlow');
  });
});

describe('spec-03 · palabra de campaña a media conversación: se registra aunque no cambie el ruteo', () => {
  // spec-11: a media conversación la palabra entra por enterProspectFlow, que repite la pregunta en la que va (o
  // reinicia si ya terminó): el paso no lo decide la escalera sino el prospecto guardado (prospect.entry.flow.test.ts).
  it('stage PROSPECTO + "SURTIR" → enterProspectFlow (no handleProspectFlow) y sí registra', async () => {
    const { run, m } = await withConversation({ stage: 'PROSPECTO' });
    await run(textMsg('SURTIR'));
    expect(m.handleProspectFlow).not.toHaveBeenCalled();
    expectOnlyFlow(m, 'enterProspectFlow');
    expect(m.recordCampaignTouch).toHaveBeenCalledWith({ waId: WAID, keyword: 'SURTIR' });
  });

  // spec-11 (un solo flujo activo): con una persona atendiendo, la palabra no cambia el ruteo (lo ve el asesor), pero
  // el origen de campaña igual se registra. spec-12 borró la pre-solicitud, que antes cubría este mismo caso.
  it.each(['SURTIR', 'APLICO'])('stage ASESOR + %j → sigue con el asesor y sí registra', async (keyword) => {
    const { run, m } = await withConversation({ stage: 'ASESOR', lastIntent: 'ASESOR' });
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg(keyword));
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expectOnlyFlow(m, 'handleAsesorFlow');
    expect(m.recordCampaignTouch).toHaveBeenCalledWith({ waId: WAID, keyword });
  });

  // La misma regla aplica a todo E27, incluido INFORMACIÓN (no es campaña: no se registra).
  it('stage ASESOR + "quiero información" → sigue con el asesor, sin flujo de prospectos y sin registro', async () => {
    const { run, m } = await withConversation({ stage: 'ASESOR', lastIntent: 'ASESOR' });
    m.handleAsesorFlow.mockResolvedValue({ handled: true });
    await run(textMsg('quiero información'));
    expect(m.enterProspectFlow).not.toHaveBeenCalled();
    expectOnlyFlow(m, 'handleAsesorFlow');
    expect(m.recordCampaignTouch).not.toHaveBeenCalled();
  });
});

describe('spec-03 · si falla el registro, el bot igual responde', () => {
  it('recordCampaignTouch rechaza → enterProspectFlow igual; un warn con messageId y palabra, sin teléfono ni texto', async () => {
    const { run, m } = subject;
    m.recordCampaignTouch.mockRejectedValue(new Error('Mongo caído'));
    await run(textMsg('SURTIR!'));
    expectOnlyFlow(m, 'enterProspectFlow');

    const warnLines = stderrLines.filter((line) => line.includes('"level":"warn"'));
    expect(warnLines).toHaveLength(1);
    expect(warnLines[0]).toContain(MESSAGE_ID);
    expect(warnLines[0]).toContain('SURTIR');
    // Ni el teléfono completo, ni su versión enmascarada (últimos 4 dígitos), ni el texto crudo.
    expect(warnLines[0]).not.toContain(WAID);
    expect(warnLines[0]).not.toContain(WAID.slice(-4));
    expect(warnLines[0]).not.toContain('SURTIR!');
  });
});

// spec-06 (tarea 0b): el catálogo ya no es fijo; el bot usa en cada mensaje las palabras ACTIVAS de BD
// (getActiveCampaignKeywords, aislado en setup/escalera.setup.ts). Mismo flujo para todas (regla WD).
describe('spec-06 · el catálogo sale de BD: palabra nueva activa sí, desactivada no', () => {
  it('"PROMO" recién dada de alta y activa → enterProspectFlow y registra PROMO', async () => {
    const { run, m } = subject;
    m.getActiveCampaignKeywords.mockResolvedValue(['SURTIR', 'APLICAR', 'ASESOR', 'APLICO', 'PROMO']);
    await run(textMsg('Promo!'));
    expect(m.getActiveCampaignKeywords).toHaveBeenCalledTimes(1);
    expect(m.enterProspectFlow).toHaveBeenCalledWith({ waId: WAID, opts: SEND_OPTS });
    expectOnlyFlow(m, 'enterProspectFlow');
    expect(m.recordCampaignTouch).toHaveBeenCalledWith({ waId: WAID, keyword: 'PROMO' });
  });

  it('"SURTIR" desactivada (ya no viene en el catálogo activo) → no entra al flujo de prospectos ni se registra', async () => {
    const { run, m } = subject;
    m.getActiveCampaignKeywords.mockResolvedValue(['APLICAR', 'ASESOR', 'APLICO']);
    await run(textMsg('SURTIR'));
    // Ya no es campaña: ningún flujo la toma y baja a la respuesta general de la escalera (un solo texto).
    expectNoOtherFlow(m);
    expect(m.recordCampaignTouch).not.toHaveBeenCalled();
    expect(m.sendText).toHaveBeenCalledTimes(1);
  });

  it('catálogo vacío (BD caída sin respaldo) → ninguna palabra coincide y el bot sigue respondiendo', async () => {
    const { run, m } = subject;
    m.getActiveCampaignKeywords.mockResolvedValue([]);
    await run(textMsg('APLICAR'));
    expectNoOtherFlow(m);
    expect(m.recordCampaignTouch).not.toHaveBeenCalled();
    expect(m.sendText).toHaveBeenCalledTimes(1);
  });
});
