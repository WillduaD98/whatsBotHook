// La escalera con un prospecto que el bot cerró y vuelve a escribir (spec-43 Parte B, grupo E11b), y sus medios.
// Entorno y colaboradores aislados: setup/escalera.setup.ts; el prospecto, con la BD falsa del embudo (findOne y el
// reclamo con updateOne). Esperados desde el spec (Parte B, "Precisión de WD", "Caso real", "Decisiones con el
// inventario de Tests" y la decisión (b) sobre los clientes):
// - texto libre o un medio de un cerrado → el texto de su cierre, UNA vez (tope de 24 h); nunca intenciones, IA ni menús;
// - dentro de las 24 h → nada; la palabra de campaña o "Solicitud" reinicia; los botones, "menú" y "regresar" siguen
//   igual; "cliente" y "retomar" reciben el motivo; un bloqueado recibe el neutro; con la atención abierta, el texto va
//   al flujo de atención;
// - sus medios no se guardan (ni se descargan): el mensaje queda solo con su tipo; una ubicación, sin coordenadas;
// - un cliente (perfil o Credit, aunque su chat no esté verificado) no recibe el motivo y su comprobante sí se guarda.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { givenContactBlock } from './helpers/contactBlockStore.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { expectNoOtherFlow, expectTextReply, FAQ_BUTTON, imageMsg, interactiveMsg, loadSubject, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type { ClosedProspectGivenInput, IncomingSubject } from './helpers/incomingMessage.types.js';

const FEW_OPEN_DAYS =
  'Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. ' +
  'Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos.';
const PRIVACY_REJECTED_MEDIA =
  'Por favor no nos mandes fotos ni documentos 🙏. Sin tu autorización del aviso de privacidad no podemos hacer tu ' +
  'proceso, por eso no los guardamos. Si cambias de opinión, escribe *Solicitud*.';
const NEUTRAL = 'Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.';
const NOW = 1_700_000_000_000;
let subject: IncomingSubject;

/** Su prospecto actual, cerrado por el bot con ese motivo. */
function givenClosed(input: ClosedProspectGivenInput): void {
  funnelDb.prospectSourceLean.mockResolvedValue({ waId: WAID, outcome: input.outcome, startedAt: new Date('2026-12-01T10:00:00.000Z') });
}

/** Los textos que mandó el bot. */
function sentTexts(): string[] {
  return subject.m.sendText.mock.calls.map(([send]) => send.text);
}

beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  subject = await loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: {} });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('E11b · texto libre de un prospecto cerrado por el bot', () => {
  it('"Abro jueves, viernes y sábado" (ABRE_POCOS_DIAS) → su texto, una vez; ni horarios, ni IA, ni menús', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('Abro jueves, viernes y sábado'));
    expectTextReply(subject.m, FEW_OPEN_DAYS);
    expect([sentTexts(), subject.m.sendButtons.mock.calls, subject.m.routeUnknownText.mock.calls]).toStrictEqual([[FEW_OPEN_DAYS], [], []]);
    expectNoOtherFlow(subject.m);
  });

  it('el reclamo de 24 h es condicional: solo si sigue cerrado por el bot y no lo recibió en las últimas 24 h', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('hola?'));
    // El orden del $in no es regla: se comparan como conjunto. spec-44 (cambio declarado): a los seis cierres del bot se
    // suma NO_CUMPLE_CONDICIONES, que cierra el panel.
    const botClosedOutcomes = expect.arrayContaining([
      'SIN_COBERTURA_ESTADO', 'SIN_COBERTURA_CIUDAD', 'SIN_COBERTURA_ZONA', 'SALIO_VOY_A_EMPEZAR', 'ABRE_POCOS_DIAS', 'NO_ACEPTO_AVISO', 'NO_CUMPLE_CONDICIONES'
    ]);
    expect(funnelDb.prospectClaimUpdateOne.mock.calls).toStrictEqual([[
      { waId: WAID, outcome: { $in: botClosedOutcomes }, $or: [{ closedReplyAt: null }, { closedReplyAt: { $lte: new Date(NOW - 24 * 60 * 60 * 1000) } }] },
      { $set: { closedReplyAt: new Date(NOW) } }
    ]]);
    expect(funnelDb.prospectClaimUpdateOne.mock.calls[0]?.[0]).toHaveProperty('outcome.$in.length', 7);
  });

  it('dentro de las 24 h (el reclamo no gana) → nada, y no sigue la escalera', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    funnelDb.prospectClaimUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    await subject.run(textMsg('ya los mandé'));
    expect([sentTexts(), subject.m.sendButtons.mock.calls]).toStrictEqual([[], []]);
    expectNoOtherFlow(subject.m);
  });

  it.each(['cliente', 'retomar'])('"%s" → su motivo', async (text) => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg(text));
    expect(sentTexts()).toStrictEqual([FEW_OPEN_DAYS]);
  });

  it.each(['menú', 'regresar'])('"%s" → el menú principal, como siempre (no su motivo)', async (text) => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg(text));
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
    expect(subject.m.sendButtons).toHaveBeenCalled();
  });

  it('la palabra de campaña → reinicia la solicitud (no su motivo)', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('SURTIR'));
    expect(subject.m.enterProspectFlow).toHaveBeenCalledTimes(1);
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
  });

  it('el botón de Preguntas frecuentes → igual que hoy (no su motivo)', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(interactiveMsg(FAQ_BUTTON.id, FAQ_BUTTON.title));
    expect(subject.m.sendFaqMenu).toHaveBeenCalledTimes(1);
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
  });

  it('con la atención personal abierta → su texto va al flujo de atención (no su motivo)', async () => {
    subject = await loadSubject(incomingMocks, { stage: 'ASESOR', lastIntent: '', slots: {} });
    subject.m.handleQueueEscapes.mockReturnValue({ handled: true });
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('quiero hablar con alguien'));
    expect(subject.m.handleQueueEscapes).toHaveBeenCalledTimes(1);
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
  });

  it('un bloqueado (cerrado como BLOQUEADO) → el neutro de spec-35 al entrar, nunca un motivo de cierre', async () => {
    givenClosed({ outcome: 'BLOQUEADO' });
    givenContactBlock({ waId: WAID });
    subject.m.enterProspectFlow.mockImplementation(async () => {
      await incomingMocks.sendText({ to: WAID, text: NEUTRAL });
      return { handled: true };
    });
    await subject.run(textMsg('SURTIR'));
    expect(sentTexts()).toStrictEqual([NEUTRAL]);
  });

  it('un cliente (Credit con su teléfono, chat sin verificar) con un prospecto cerrado → no recibe el motivo', async () => {
    subject.m.isKnownClient.mockResolvedValue(true);
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('hola'));
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
    expect(funnelDb.prospectClaimUpdateOne).not.toHaveBeenCalled();
  });
});

// spec-44 (decisión (c)): "No cumplió condiciones" lo cierra el panel y solo el panel lo reactiva.
const NOT_ELIGIBLE =
  'Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. ' +
  'Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo.';

describe('E11b · "No cumplió condiciones" (spec-44)', () => {
  it('texto libre → su motivo (el texto aprobado), una vez', async () => {
    givenClosed({ outcome: 'NO_CUMPLE_CONDICIONES' });
    await subject.run(textMsg('ya tengo todo listo'));
    expect(sentTexts()).toStrictEqual([NOT_ELIGIBLE]);
    expectNoOtherFlow(subject.m);
  });

  it.each(['SURTIR', 'Solicitud', 'información'])('"%s" NO lo reinicia → su motivo, sin entrar al flujo de prospectos', async (text) => {
    givenClosed({ outcome: 'NO_CUMPLE_CONDICIONES' });
    await subject.run(textMsg(text));
    expect(sentTexts()).toStrictEqual([NOT_ELIGIBLE]);
    expect(subject.m.enterProspectFlow).not.toHaveBeenCalled();
  });

  it('una foto → su motivo, sin descargarla ni guardar el archivo', async () => {
    givenClosed({ outcome: 'NO_CUMPLE_CONDICIONES' });
    await subject.run(imageMsg({ id: 'f1', mime_type: 'image/jpeg' }));
    expect(sentTexts()).toStrictEqual([NOT_ELIGIBLE]);
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
  });

  it('un cliente con ese motivo → no recibe el motivo', async () => {
    subject.m.isKnownClient.mockResolvedValue(true);
    givenClosed({ outcome: 'NO_CUMPLE_CONDICIONES' });
    await subject.run(textMsg('hola'));
    expect(sentTexts()).not.toContain(NOT_ELIGIBLE);
  });

  it('un cerrado por el bot con "Solicitud" → sí reinicia, como en spec-43', async () => {
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    await subject.run(textMsg('Solicitud'));
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
    expect(subject.m.enterProspectFlow).toHaveBeenCalledTimes(1);
  });
});

describe('E11b · medios de un prospecto cerrado (no se guardan)', () => {
  it('caso real: en Preguntas frecuentes manda 5 fotos → UN solo motivo, ningún menú, nada descargado ni guardado con archivo', async () => {
    subject = await loadSubject(incomingMocks, { stage: 'FAQ_MENU', lastIntent: '', slots: {} });
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    funnelDb.prospectClaimUpdateOne
      .mockResolvedValueOnce({ acknowledged: true, matchedCount: 1, modifiedCount: 1 })
      .mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    for (const id of ['f1', 'f2', 'f3', 'f4', 'f5']) await subject.run(imageMsg({ id, mime_type: 'image/jpeg' }));
    expect(sentTexts()).toStrictEqual([FEW_OPEN_DAYS]);
    expect([subject.m.sendFaqMenu.mock.calls, subject.m.handleFaqFlow.mock.calls, subject.m.sendButtons.mock.calls]).toStrictEqual([[], [], []]);
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
    expect(subject.m.saveIncomingMessage.mock.calls.map(([record]) => [record.type, record.mediaUrl, record.mimeType])).toStrictEqual(
      Array.from({ length: 5 }, () => ['image', undefined, undefined])
    );
  });

  it('NO_ACEPTO_AVISO + foto → el texto de no mandar fotos; sin descargar ni guardar el archivo', async () => {
    givenClosed({ outcome: 'NO_ACEPTO_AVISO' });
    await subject.run(imageMsg({ id: 'ine', mime_type: 'image/jpeg', caption: 'mi INE' }));
    expect(sentTexts()).toStrictEqual([PRIVACY_REJECTED_MEDIA]);
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
    expect(subject.m.saveIncomingMessage.mock.calls[0]?.[0]).toMatchObject({ type: 'image' });
    expect(subject.m.saveIncomingMessage.mock.calls[0]?.[0]).not.toHaveProperty('mediaUrl', expect.any(String));
  });

  it('la ubicación de un cerrado → se guarda sin coordenadas', async () => {
    givenClosed({ outcome: 'SIN_COBERTURA_ZONA' });
    await subject.run({ from: WAID, id: 'wamid.LOC', type: 'location', location: { latitude: '21.125', longitude: '-101.686' } });
    const [record] = subject.m.saveIncomingMessage.mock.calls[0] ?? [];
    expect([record?.type, record?.location]).toStrictEqual(['location', undefined]);
  });

  it('en curso SIN el aviso aceptado + foto → sigue en su flujo, sin descargar el archivo', async () => {
    subject = await loadSubject(incomingMocks, { stage: 'PROSPECTO', lastIntent: '', slots: {} });
    funnelDb.prospectSourceLean.mockResolvedValue({ waId: WAID, outcome: 'EN_CURSO', startedAt: new Date('2026-12-01T10:00:00.000Z') });
    subject.m.handleProspectFlow.mockResolvedValue({ handled: true });
    await subject.run(imageMsg({ id: 'f1', mime_type: 'image/jpeg' }));
    expect([subject.m.getMediaUrl.mock.calls, subject.m.downloadMedia.mock.calls]).toStrictEqual([[], []]);
    expect(subject.m.handleProspectFlow).toHaveBeenCalledTimes(1);
  });

  it('un cliente (Credit, chat sin verificar) con prospecto cerrado manda la foto de su pago → se descarga y E5 la toma como comprobante; sin motivo', async () => {
    subject.m.isKnownClient.mockResolvedValue(true);
    givenClosed({ outcome: 'ABRE_POCOS_DIAS' });
    subject.m.receiveLinkedReceipt.mockResolvedValue(true);
    await subject.run(imageMsg({ id: 'pago', mime_type: 'image/jpeg' }));
    expect(subject.m.downloadMedia).toHaveBeenCalledTimes(1);
    expect(subject.m.receiveLinkedReceipt).toHaveBeenCalledWith(expect.objectContaining({ mediaUrl: `/uploads/${WAID}-${NOW}-pago.jpeg` }));
    expect(sentTexts()).not.toContain(FEW_OPEN_DAYS);
  });
});
