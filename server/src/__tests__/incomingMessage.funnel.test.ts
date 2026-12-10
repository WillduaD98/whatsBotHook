// spec-14 A1 en processIncomingMessage (proyecto vitest "escalera"): la entrada al embudo de quien le escribe al bot
// por primera vez y el clic del anuncio (`referral.ctwa_clid`). Frontera falsa: setup/escalera.setup.ts y
// setup/funnel.setup.ts (modelos FunnelLead, FunnelStageChange y AdReferral); funnel.service y adReferral.service
// corren reales. Esperados desde spec-14:
// - "escribe por primera vez → Nuevo" (A1), con su entrada en el historial: from vacío, el bot como actor (Inventario
//   A1: "se registra también la entrada a NUEVO").
// - H1 ("Corrección después del NO PASA de A1"): quien escribe sin estar en el embudo pero ya fue prospecto no pasa por
//   NUEVO: entra directo a la etapa del mapeo del acomodo, desde su último cambio, con el bot como actor.
// - Los clientes no entran (regla 1, P6, "clienteVerificado cuenta como cliente"): ClienteCredito activo o no, o la
//   conversación verificada. Quien ya está en el embudo no se toca.
// - "El cambio de etapa no frena ni rompe la respuesta al cliente. Si falla, se loguea sin PII." (A1)
// - El `ctwa_clid` se guarda por waId, primer y último clic con fecha, en un upsert atómico; si falla, el log lleva solo
//   el messageId (Inventario A1), nunca el clid ni el teléfono. No se manda a ningún lado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { incomingMocks } from './helpers/incomingMessageMocks.js';
import { loadSubject, MESSAGE_ID, textMsg, WAID } from './helpers/incomingMessageFixtures.js';
import type { IncomingSubject, SentToClientCalls, SentToClientInput, WithConversationInput } from './helpers/incomingMessage.types.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const CLID = 'ARAkLmN0pQrStUvWxYz-prueba';
const AD_MESSAGE = { ...textMsg('Hola'), referral: { source_type: 'ad', source_id: '120200000000000001', ctwa_clid: CLID } };

/** El service recién cargado, con la conversación en `start` más lo que pida el caso. */
async function withConversation(input: WithConversationInput): Promise<IncomingSubject> {
  return loadSubject(incomingMocks, { stage: 'start', lastIntent: '', slots: {}, ...input.conversation });
}

/** Lo que el bot le mandó al cliente (para comparar la respuesta con y sin falla). */
function sentToClient(input: SentToClientInput): SentToClientCalls {
  return [input.subject.m.sendText.mock.calls, input.subject.m.sendButtons.mock.calls];
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('spec-14 · entrada al embudo (NUEVO)', () => {
  it('escribe por primera vez sin ser cliente ni haber sido prospecto → NUEVO (upsert por waId) y su historial a nombre del bot', async () => {
    const { run } = await withConversation({ conversation: {} });
    await run(textMsg('Hola'));

    expect(incomingMocks.existsClienteCredito).toHaveBeenCalledWith({ waId: WAID });
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([
      [{ waId: WAID }, { $setOnInsert: { stage: 'NUEVO', stageEnteredAt: expect.any(Date) } }, { upsert: true }]
    ]);
    const [[change]] = funnelDb.historyCreate.mock.calls;
    expect(change).toStrictEqual({ waId: WAID, to: 'NUEVO', actor: { kind: 'BOT' }, at: expect.any(Date) });
    const [[, setOnInsert]] = funnelDb.leadUpdateOne.mock.calls;
    expect(change.at).toBe(setOnInsert.$setOnInsert.stageEnteredAt);
  });

  it.each([
    { label: 'ya está en el embudo', exists: true, cliente: false, conversation: {} },
    { label: 'está en ClienteCredito (activo o no)', exists: false, cliente: true, conversation: {} },
    { label: 'su conversación verificó su crédito (clienteVerificado)', exists: false, cliente: false, conversation: { clienteVerificado: true } }
  ])('$label → no se escribe nada en el embudo', async ({ exists, cliente, conversation }) => {
    const { run, m } = await withConversation({ conversation });
    if (exists) funnelDb.leadExists.mockResolvedValue({ _id: 'lead' });
    m.existsClienteCredito.mockResolvedValue(cliente);
    await run(textMsg('Hola'));
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'POR_CONFIRMAR', outcome: 'POR_CONFIRMAR', placement: { stage: 'SOLICITUD_COMPLETA' } },
    {
      label: 'salió sin cobertura de ciudad',
      outcome: 'SIN_COBERTURA_CIUDAD',
      placement: { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }
    }
  ])('ya fue prospecto ($label) y no está en el embudo → entra directo a su etapa, nunca a NUEVO', async ({ outcome, placement }) => {
    const { run } = await withConversation({ conversation: {} });
    const updatedAt = new Date('2026-11-21T12:00:00.000Z');
    funnelDb.prospectSourceLean.mockResolvedValue({ waId: WAID, outcome, startedAt: new Date('2026-11-20T10:00:00.000Z'), updatedAt });
    await run(textMsg('Hola'));

    expect(funnelDb.prospectFindOne).toHaveBeenCalledWith({ waId: WAID }, { waId: 1, outcome: 1, startedAt: 1, updatedAt: 1, _id: 0 });
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([
      [{ waId: WAID }, { $setOnInsert: { ...placement, stageEnteredAt: updatedAt } }, { upsert: true }]
    ]);
    // spec-39 (cambio declarado, decisión 5): las llaves `undefined` ya no viajan; en Mongo se guarda lo mismo.
    const reason = 'lostReason' in placement ? { lostReason: placement.lostReason } : {};
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{ waId: WAID, to: placement.stage, ...reason, actor: { kind: 'BOT' }, at: updatedAt }]]);
  });

  it('cliente que también fue prospecto → no entra (ni se busca su prospecto)', async () => {
    const { run, m } = await withConversation({ conversation: {} });
    m.existsClienteCredito.mockResolvedValue(true);
    // spec-43: el mismo hecho (es cliente del piloto) visto por la regla de los prospectos cerrados.
    m.isKnownClient.mockResolvedValue(true);
    funnelDb.prospectSourceLean.mockResolvedValue({ waId: WAID, outcome: 'POR_CONFIRMAR', startedAt: new Date('2026-11-20T10:00:00.000Z') });
    await run(textMsg('Hola'));
    expect(funnelDb.prospectFindOne).not.toHaveBeenCalled();
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  // spec-28 punto 7 (WD 2026-12-09: "si, apruebo"): la ubicación del prospecto ya no se salta la entrada al embudo.
  it('ubicación del prospecto en su paso (handleProspectLocation → true) → también entra a NUEVO, antes de que la atienda su flujo', async () => {
    const { run, m } = await withConversation({ conversation: {} });
    m.handleProspectLocation.mockResolvedValue(true);
    await run({ from: WAID, id: MESSAGE_ID, type: 'location', location: { latitude: '21.125', longitude: '-101.686' } });

    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([
      [{ waId: WAID }, { $setOnInsert: { stage: 'NUEVO', stageEnteredAt: expect.any(Date) } }, { upsert: true }]
    ]);
    const [entryOrder] = funnelDb.leadUpdateOne.mock.invocationCallOrder;
    const [flowOrder] = m.handleProspectLocation.mock.invocationCallOrder;
    expect(entryOrder).toBeLessThan(flowOrder ?? 0);
  });

  it('otro mensaje ganó el upsert (no lo creó este) → sin entrada en el historial', async () => {
    const { run } = await withConversation({ conversation: {} });
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 0, upsertedCount: 0 });
    await run(textMsg('Hola'));
    expect(funnelDb.historyCreate).not.toHaveBeenCalled();
  });
});

describe('spec-14 · si el embudo falla, el bot responde igual', () => {
  it.each([
    { label: 'duplicado (11000: otro mensaje lo creó al mismo tiempo)', error: Object.assign(new Error('E11000'), { code: 11000 }), warns: 0 },
    { label: 'BD caída', error: new Error('Mongo caído'), warns: 1 }
  ])('$label → misma respuesta al cliente', async ({ error, warns }) => {
    const ok = await withConversation({ conversation: {} });
    await ok.run(textMsg('Hola'));
    const expected = sentToClient({ subject: ok });

    const failing = await withConversation({ conversation: {} });
    funnelDb.leadUpdateOne.mockRejectedValue(error);
    await failing.run(textMsg('Hola'));
    expect(sentToClient({ subject: failing })).toStrictEqual(expected);
    expect(expected[1]?.length).toBeGreaterThan(0);

    const lines = loggedLinesAt({ level: 'warn' }).filter((line) => line.module === 'funnel');
    expect(lines).toHaveLength(warns);
    for (const line of lines) {
      expect(line.messageId).toBe(MESSAGE_ID);
      expect(JSON.stringify(line)).not.toContain(WAID.slice(-10));
    }
  });
});

describe('spec-14 · clic del anuncio (ctwa_clid)', () => {
  it('mensaje con referral → un upsert por waId: primer clic solo al crear, último clic siempre, con fecha', async () => {
    const { run } = await withConversation({ conversation: {} });
    await run(AD_MESSAGE);
    expect(funnelDb.referralUpdateOne.mock.calls).toStrictEqual([
      [
        { waId: WAID },
        { $setOnInsert: { firstCtwaClid: CLID, firstAt: expect.any(Date) }, $set: { lastCtwaClid: CLID, lastAt: expect.any(Date) } },
        { upsert: true }
      ]
    ]);
  });

  it.each([
    ['sin referral', textMsg('Hola')],
    ['referral sin ctwa_clid', { ...textMsg('Hola'), referral: { source_type: 'ad' } }],
    ['ctwa_clid de 513 caracteres', { ...textMsg('Hola'), referral: { ctwa_clid: 'a'.repeat(513) } }]
  ])('%s → no se guarda nada', async (_label, msg) => {
    const { run } = await withConversation({ conversation: {} });
    await run(msg);
    expect(funnelDb.referralUpdateOne).not.toHaveBeenCalled();
  });

  it('falla al guardar el clic → misma respuesta al cliente; warn solo con el messageId (sin clid ni teléfono)', async () => {
    const ok = await withConversation({ conversation: {} });
    await ok.run(AD_MESSAGE);
    const expected = sentToClient({ subject: ok });

    const failing = await withConversation({ conversation: {} });
    funnelDb.referralUpdateOne.mockRejectedValue(new Error('Mongo caído'));
    await failing.run(AD_MESSAGE);
    expect(sentToClient({ subject: failing })).toStrictEqual(expected);

    const lines = loggedLinesAt({ level: 'warn' }).filter((line) => line.module === 'ad-referral');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ messageId: MESSAGE_ID });
    expect(JSON.stringify(lines[0])).not.toContain(CLID);
    expect(JSON.stringify(lines[0])).not.toContain(WAID.slice(-10));
  });
});
