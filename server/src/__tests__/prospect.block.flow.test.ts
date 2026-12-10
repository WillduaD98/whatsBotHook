// Flujo de prospectos con el contacto bloqueado (spec-35), por sus tres entradas reales. Frontera falsa:
// setup/prospect.setup.ts (más la Cartera y la cascada) y setup/funnel.setup.ts (embudo y bloqueo,
// helpers/contactBlockStore.ts); flujo, contactBlock.flow/service, mappers y `_shared` corren reales. Esperados:
// - "Aprobado por WD" 3: un bloqueado no avanza y recibe el mensaje neutro literal (nunca "estafa" ni "moroso");
// - "Decisiones de WD" 1: como máximo uno cada 24 h por contacto; dentro de ese plazo, ni respuesta ni avance; a las
//   24 h exactas, otra vez; dos mensajes a la vez → una sola respuesta;
// - "Decisiones del inventario": la guarda va ANTES del reenvío de la visita confirmada (C2);
// - "Confirmaciones de WD" 2 y "Conductas declaradas" (5): la detección de morosos actúa solo al empezar una solicitud
//   nueva; si tiene pagos atrasados en la Cartera se bloquea solo como "Cliente moroso" (por el bot), con la cascada,
//   y recibe el neutro en ese momento (cuenta para las 24 h).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { leadAt } from './helpers/funnelFixtures.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import { C_WAITING, T1_WELCOME, T2_HAS_BUSINESS, T7_LOCATION } from './helpers/prospectExpectedMessages.js';
import { LEON_POINT } from './helpers/prospectFixtures.js';
import { prospectMocks } from './helpers/prospectFlowMocks.js';
import { enterFlow, expectNoWrite, givenNow, givenProspect, givenWriteReturns, sentInOrder, shareLocation, typeText } from './helpers/prospectFlowHarness.js';
import { AT_HAS_BUSINESS, AT_LOCATION, AWAITING_VISIT, PROSPECT_WAID, VISIT_CONFIRMED } from './helpers/prospectSeeds.js';

/** El teléfono del prospecto en el formato interno (52 + 10 dígitos), como lo guarda el bloqueo. */
const SAVED_WAID = '524771234567';
const NOW_ISO = '2026-12-09T18:00:00.000Z';
const NEUTRAL = { kind: 'text', text: 'Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.' } as const;

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('contacto bloqueado · el mensaje neutro y nada más', () => {
  it('entra por palabra de campaña → solo el neutro: sin bienvenida, sin leer ni escribir su solicitud, sin moverlo en el embudo', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
    expectNoWrite();
    expect([prospectMocks.prospect.findOne.mock.calls, prospectMocks.updateConversationState.mock.calls, funnelDb.leadUpdateOne.mock.calls]).toStrictEqual([[], [], []]);
    expect(storedContactBlock({ waId: SAVED_WAID })?.lastNeutralReplyAt).toStrictEqual(new Date(NOW_ISO));
  });

  it('tenía la visita confirmada que no ha pasado → el neutro, no C2', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID });
    givenProspect({ prospect: VISIT_CONFIRMED });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
  });

  it('a media solicitud contesta una pregunta → el neutro, no avanza', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID });
    givenProspect({ prospect: AT_HAS_BUSINESS });
    expect(await typeText({ text: 'Sí' })).toStrictEqual({ handled: true });
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
    expectNoWrite();
  });

  it('en el paso de ubicación comparte su ubicación → el neutro, no se clasifica', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID });
    givenProspect({ prospect: AT_LOCATION });
    expect(await shareLocation({ location: LEON_POINT })).toBe(true);
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
    expectNoWrite();
  });

  it('desbloqueado (bloqueo inactivo) → el flujo normal: bienvenida T1 y T2', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
  });
});

describe('contacto bloqueado · como máximo un neutro cada 24 h', () => {
  it.each([
    ['24 h menos 1 ms después del último', '2026-12-09T18:00:00.001Z', []],
    ['24 h exactas después del último', '2026-12-09T18:00:00.000Z', [NEUTRAL]]
  ])('%s → %j', async (_label, lastNeutralReplyAt, expected) => {
    givenNow({ iso: '2026-12-10T18:00:00.000Z' });
    givenContactBlock({ waId: SAVED_WAID, lastNeutralReplyAt: new Date(lastNeutralReplyAt) });
    givenProspect({ prospect: AT_HAS_BUSINESS });
    expect(await typeText({ text: 'Sí' })).toStrictEqual({ handled: true });
    expect(sentInOrder()).toStrictEqual(expected);
    expectNoWrite();
  });

  it('dentro de las 24 h vuelve a escribir la palabra de campaña → nada; no se reinicia su solicitud', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID, lastNeutralReplyAt: new Date('2026-12-09T08:00:00.000Z') });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([]);
    expectNoWrite();
  });

  it('dos mensajes a la vez → una sola respuesta', async () => {
    givenNow({ iso: NOW_ISO });
    givenContactBlock({ waId: SAVED_WAID });
    givenProspect({ prospect: AT_HAS_BUSINESS });
    await Promise.all([typeText({ text: 'Sí' }), typeText({ text: 'Hola?' })]);
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
  });
});

describe('detección de morosos · solo al empezar una solicitud nueva', () => {
  it('nunca entró y tiene pagos atrasados → se bloquea solo como Cliente moroso (bot), con la cascada, y recibe el neutro', async () => {
    givenNow({ iso: NOW_ISO });
    prospectMocks.hasLatePayment.mockResolvedValue(true);
    funnelDb.leadFoundLean.mockResolvedValue({ ...leadAt({ stage: 'NUEVO' }), waId: SAVED_WAID });
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
    const now = new Date(NOW_ISO);

    await enterFlow();

    expect(prospectMocks.hasLatePayment.mock.calls).toStrictEqual([[{ waId: PROSPECT_WAID, now }]]);
    expect(sentInOrder()).toStrictEqual([NEUTRAL]);
    expect(contactBlockDb.blocks.map(({ _id, ...block }) => block)).toStrictEqual([
      { waId: SAVED_WAID, active: true, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: now, lastNeutralReplyAt: now, lastAttentionAt: null }
    ]);
    expect(contactBlockDb.changes.map(({ _id, ...change }) => change)).toStrictEqual([
      { waId: SAVED_WAID, action: 'BLOCK', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT' }, at: now }
    ]);
    // La cascada: su solicitud se cierra, Perdido por moroso, eventos a Meta cancelados y la conversación sale del flujo.
    expect(prospectMocks.prospect.findOneAndUpdate.mock.calls.map(([, update]) => update)).toStrictEqual([
      { $set: { step: 'DONE', outcome: 'BLOQUEADO', finishedAt: now } }
    ]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{ waId: SAVED_WAID, from: 'NUEVO', to: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', actor: { kind: 'BOT' }, at: now }]]);
    expect(prospectMocks.metaEventUpdateMany.mock.calls).toStrictEqual([[{ waId: { $in: [SAVED_WAID, PROSPECT_WAID] }, status: 'PENDING' }, { $set: { status: 'CANCELLED' } }]]);
    expect(prospectMocks.conversationUpdateOne).toHaveBeenCalledTimes(1);
    expect(prospectMocks.updateConversationState.mock.calls).toStrictEqual([]);
    const blockLines = loggedInfoLines().filter((line) => line.module === 'contact-block');
    expect(blockLines.map(({ message, reason, source }) => ({ message, reason, source }))).toStrictEqual([
      { message: 'Contacto bloqueado solo por pagos atrasados', reason: 'CLIENTE_MOROSO', source: 'AUTO' }
    ]);
    expect(JSON.stringify(loggedInfoLines())).not.toContain('4771234567');
  });

  it('sin pagos atrasados → empieza normal (T1 y T2) y no se bloquea', async () => {
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect([sentInOrder(), contactBlockDb.blocks, prospectMocks.hasLatePayment.mock.calls.length]).toStrictEqual([[T1_WELCOME, T2_HAS_BUSINESS], [], 1]);
  });

  it.each([
    ['va a la mitad (ubicación)', AT_LOCATION, [T7_LOCATION]],
    ['solicitud por confirmar', AWAITING_VISIT, [C_WAITING]]
  ])('%s con pagos atrasados → sigue como siempre; la Cartera ni se consulta', async (_label, prospect, expected) => {
    prospectMocks.hasLatePayment.mockResolvedValue(true);
    givenProspect({ prospect });
    await enterFlow();
    expect([sentInOrder(), prospectMocks.hasLatePayment.mock.calls, contactBlockDb.blocks]).toStrictEqual([expected, [], []]);
  });
});
