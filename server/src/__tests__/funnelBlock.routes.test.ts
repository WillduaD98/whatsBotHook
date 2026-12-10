// "Bloquear" y "Desbloquear" desde la ficha del embudo (spec-35): POST /api/funnel/:id/block|unblock y
// POST /api/funnel/conversation/:conversationId/block|unblock, y el aviso GET /api/funnel-blocks/auto-notice. Frontera
// falsa: setup/funnel.setup.ts (embudo y bloqueo, helpers/contactBlockStore.ts) y setup/funnelRoutes.setup.ts; router
// de /api, requireAuth, Zod, flows, services, mappers y errorHandler corren reales. Esperados desde el spec:
// - "Aprobado por WD" 1 y 2: dos motivos ("Cliente moroso" y "Sospecha de fraude") y nota opcional; la tarjeta pasa a
//   Perdido con ese motivo y lleva el sello (motivo, de dónde vino y desde cuándo);
// - "Reglas de seguridad": rutas con requireAuth; quién lo hizo sale del token; lista blanca (solo motivo y nota);
// - punto 7 y "Conductas declaradas por el Implementador" (1): desbloquear queda en el historial (quién, cuándo, por
//   qué) y la tarjeta se queda en Perdido;
// - "Diseño (Arquitecto)": los motivos del bloqueo nunca entran por "Mover a…", y un bloqueado no se mueve (409).
// - Los textos de los 409 nuevos esperan la aprobación de WD: aquí solo el status y el código.
import { describe, expect, it, vi } from 'vitest';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';
import type { GivenLeadForBlockInput } from './helpers/contactBlockTest.types.js';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { CONVERSATION_ID } from './helpers/funnelDetailFixtures.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { FUNNEL_PANEL_USER, funnelRequest } from './helpers/funnelRoutesHarness.js';

const NOW = new Date('2026-12-09T18:00:00.000Z');
const BLOCK_PATH = `/funnel/${LEAD_ID}/block`;
const UNBLOCK_PATH = `/funnel/${LEAD_ID}/unblock`;
const INVALID_DATA = { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' };
const NOT_ALLOWED = { message: 'Ese cambio de etapa no está permitido.', code: 'MOVIMIENTO_NO_PERMITIDO' };
const NOT_FOUND = { message: 'No encontramos a esa persona en el embudo.', code: 'PERSONA_NO_ENCONTRADA' };
// "Textos aprobados por WD" (2026-12-10): los tres 409 del bloqueo, literales.
const BLOCKED = { message: 'Este contacto está bloqueado. Desbloquéalo antes de moverlo.', code: 'CONTACTO_BLOQUEADO' };
const ALREADY_BLOCKED = { message: 'Este contacto ya está bloqueado. Recarga la ficha.', code: 'CONTACTO_YA_BLOQUEADO' };
const NOT_BLOCKED = { message: 'Este contacto ya no está bloqueado. Recarga la ficha.', code: 'CONTACTO_NO_BLOQUEADO' };

/** La persona del embudo antes del bloqueo (la lee "Bloquear" y el paso a Perdido) y como la lee la ficha después. */
function givenLeadForBlock(input: GivenLeadForBlockInput): void {
  funnelDb.leadByIdLean.mockResolvedValueOnce(input.before).mockResolvedValueOnce(input.after);
  funnelDb.leadFoundLean.mockResolvedValue(input.before);
  funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
}

describe('spec-35 · las rutas del bloqueo son privadas (requireAuth, §23)', () => {
  it.each([
    ['POST', BLOCK_PATH],
    ['POST', UNBLOCK_PATH],
    ['POST', `/funnel/conversation/${CONVERSATION_ID}/block`],
    ['POST', `/funnel/conversation/${CONVERSATION_ID}/unblock`],
    ['GET', '/funnel-blocks/auto-notice']
  ] as const)('%s %s sin token → 401 y no bloquea nada', async (method, path) => {
    const json = method === 'POST' ? { reason: 'SOSPECHA_FRAUDE' } : undefined;
    const result = await funnelRequest({ method, path, json, authorization: null });
    expect(result.status).toBe(401);
    expect(contactBlockDb.blocks).toStrictEqual([]);
  });
});

describe('POST /api/funnel/:id/block · "Bloquear"', () => {
  it('Sospecha de fraude con nota → Perdido con ese motivo, sello, sin movimientos, historial con el usuario del token', async () => {
    givenLeadForBlock({ before: leadAt({ stage: 'CALIFICANDO' }), after: leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'CALIFICANDO', stageEnteredAt: NOW }) });
    const json = { reason: 'SOSPECHA_FRAUDE', note: '  Usó la INE de otra persona  ', username: 'otro-usuario', waId: '520000000000', source: 'AUTO' };

    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json });

    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    expect(body.card).toMatchObject({
      stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', allowedMoves: [],
      block: { reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: '2026-12-09T18:00:00.000Z' }
    });
    expect(body.blockHistory).toStrictEqual([{
      action: 'BLOCK', reason: 'SOSPECHA_FRAUDE', source: 'PANEL', note: 'Usó la INE de otra persona',
      actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: '2026-12-09T18:00:00.000Z'
    }]);
    // El teléfono sale del documento guardado, nunca del body.
    expect(contactBlockDb.blocks.map(({ _id, ...block }) => block)).toStrictEqual([
      { waId: LEAD_WAID, active: true, reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: NOW, lastNeutralReplyAt: null, lastAttentionAt: null }
    ]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'CALIFICANDO', to: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: NOW
    }]]);
  });

  it('Cliente moroso sin nota → la nota queda null; una nota en blanco también', async () => {
    givenLeadForBlock({ before: leadAt({ stage: 'NUEVO' }), after: leadAt({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'NUEVO' }) });
    await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'CLIENTE_MOROSO', note: '   ' } });
    expect(contactBlockDb.changes.map((change) => [change.action, change.reason, change.note])).toStrictEqual([['BLOCK', 'CLIENTE_MOROSO', null]]);
  });

  it.each([
    ['sin motivo', {}],
    ['motivo que no es del bloqueo', { reason: 'DESISTIO' }],
    ['motivo inventado', { reason: 'ESTAFADOR' }],
    ['nota de 501 caracteres', { reason: 'SOSPECHA_FRAUDE', note: 'x'.repeat(501) }]
  ])('%s → 400 datos inválidos, sin bloquear', async (_label, json) => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, INVALID_DATA]);
    expect(contactBlockDb.blocks).toStrictEqual([]);
  });

  it('nota de 500 caracteres → se acepta completa', async () => {
    givenLeadForBlock({ before: leadAt({ stage: 'NUEVO' }), after: leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'NUEVO' }) });
    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'SOSPECHA_FRAUDE', note: 'x'.repeat(500) } });
    expect([result.status, contactBlockDb.changes[0]?.note]).toStrictEqual([200, 'x'.repeat(500)]);
  });

  it('ya estaba bloqueado → 409 CONTACTO_YA_BLOQUEADO; no cambia el bloqueo ni deja otra entrada', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'NUEVO' }));
    givenContactBlock({ waId: LEAD_WAID, reason: 'SOSPECHA_FRAUDE' });
    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'CLIENTE_MOROSO' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, ALREADY_BLOCKED]);
    expect([storedContactBlock({ waId: LEAD_WAID })?.reason, contactBlockDb.changes]).toStrictEqual(['SOSPECHA_FRAUDE', []]);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it('la persona no existe → 404, sin bloquear', async () => {
    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'SOSPECHA_FRAUDE' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([404, NOT_FOUND]);
    expect(contactBlockDb.blocks).toStrictEqual([]);
  });
});

describe('POST /api/funnel/:id/unblock · "Desbloquear"', () => {
  it('→ el sello se quita, la tarjeta se queda en Perdido y el historial suma quién, cuándo y por qué', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'CALIFICANDO' });
    funnelDb.leadByIdLean.mockResolvedValue(lost);
    givenContactBlock({ waId: LEAD_WAID, reason: 'SOSPECHA_FRAUDE' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);

    const result = await funnelRequest({ method: 'POST', path: UNBLOCK_PATH, json: { note: 'Se aclaró con su INE', username: 'otro-usuario' } });

    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    expect(body.card).toMatchObject({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', allowedMoves: ['CALIFICANDO'], block: null });
    expect(body.blockHistory).toStrictEqual([{
      action: 'UNBLOCK', reason: 'SOSPECHA_FRAUDE', source: null, note: 'Se aclaró con su INE',
      actor: { kind: 'PANEL', username: FUNNEL_PANEL_USER }, at: '2026-12-09T18:00:00.000Z'
    }]);
    expect(storedContactBlock({ waId: LEAD_WAID })?.active).toBe(false);
    expect([funnelDb.leadUpdateOne.mock.calls, funnelDb.historyCreate.mock.calls]).toStrictEqual([[], []]);
  });

  it('no estaba bloqueado → 409 CONTACTO_NO_BLOQUEADO, sin historial', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    const result = await funnelRequest({ method: 'POST', path: UNBLOCK_PATH, json: {} });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, NOT_BLOCKED]);
    expect(contactBlockDb.changes).toStrictEqual([]);
  });

  it('bloquear, desbloquear y volver a bloquear → las tres entradas en el historial, la más reciente primero', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'CALIFICANDO' });
    funnelDb.leadByIdLean.mockResolvedValue(lost);
    funnelDb.leadFoundLean.mockResolvedValue(lost);
    funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T14:00:00.000Z'));
    await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'SOSPECHA_FRAUDE' } });
    vi.setSystemTime(new Date('2026-12-09T16:00:00.000Z'));
    await funnelRequest({ method: 'POST', path: UNBLOCK_PATH, json: {} });
    vi.setSystemTime(NOW);
    const result = await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'CLIENTE_MOROSO' } });
    const history = JSON.parse(result.text).blockHistory;
    expect(history.map((change: { action: string; reason: string; at: string }) => [change.action, change.reason, change.at])).toStrictEqual([
      ['BLOCK', 'CLIENTE_MOROSO', '2026-12-09T18:00:00.000Z'],
      ['UNBLOCK', 'SOSPECHA_FRAUDE', '2026-12-09T16:00:00.000Z'],
      ['BLOCK', 'SOSPECHA_FRAUDE', '2026-12-09T14:00:00.000Z']
    ]);
  });
});

describe('"Mover a…" y el bloqueo', () => {
  it('un bloqueado no se mueve → 409 CONTACTO_BLOQUEADO, sin escribir', async () => {
    // La persona guardada con 521; el bloqueo, en el formato interno (como lo guarda la app).
    funnelDb.leadByIdLean.mockResolvedValue({ ...leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'CALIFICANDO' }), waId: '5215512345678' });
    givenContactBlock({ waId: LEAD_WAID, reason: 'SOSPECHA_FRAUDE' });
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'PERDIDO', to: 'CALIFICANDO' } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([409, BLOCKED]);
    expect(funnelDb.leadUpdateOne).not.toHaveBeenCalled();
  });

  it.each(['CLIENTE_MOROSO', 'SOSPECHA_FRAUDE'])('a Perdido con el motivo del bloqueo %s → 400 movimiento no permitido, sin escribir ni bloquear', async (lostReason) => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CALIFICANDO' }));
    const result = await funnelRequest({ method: 'POST', path: `/funnel/${LEAD_ID}/move`, json: { from: 'CALIFICANDO', to: 'PERDIDO', lostReason } });
    expect([result.status, JSON.parse(result.text)]).toStrictEqual([400, NOT_ALLOWED]);
    expect([funnelDb.leadUpdateOne.mock.calls, contactBlockDb.blocks]).toStrictEqual([[], []]);
  });
});

describe('POST /api/funnel/conversation/:conversationId/block · quien no está en el embudo', () => {
  it('un cliente sin tarjeta → se bloquea por el teléfono de su conversación; sin escrituras del embudo', async () => {
    funnelBoardDb.conversation.byIdLean.mockResolvedValue({ waId: LEAD_WAID });
    const result = await funnelRequest({ method: 'POST', path: `/funnel/conversation/${CONVERSATION_ID}/block`, json: { reason: 'CLIENTE_MOROSO' } });
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).card).toMatchObject({ leadId: null, waId: LEAD_WAID, block: { reason: 'CLIENTE_MOROSO', source: 'PANEL' } });
    expect(storedContactBlock({ waId: LEAD_WAID })?.active).toBe(true);
    expect([funnelDb.leadUpdateOne.mock.calls, funnelDb.historyCreate.mock.calls]).toStrictEqual([[], []]);
  });

  it.each([
    { label: 'la conversación no existe', conversationId: CONVERSATION_ID, status: 404 },
    { label: 'id que no es de Mongo', conversationId: 'no-es-un-id', status: 400 }
  ])('$label → $status, sin bloquear', async ({ conversationId, status }) => {
    const result = await funnelRequest({ method: 'POST', path: `/funnel/conversation/${conversationId}/block`, json: { reason: 'CLIENTE_MOROSO' } });
    expect(result.status).toBe(status);
    expect(contactBlockDb.blocks).toStrictEqual([]);
  });

  it('desbloquear por la conversación → historial con el usuario del token', async () => {
    funnelBoardDb.conversation.byIdLean.mockResolvedValue({ waId: LEAD_WAID });
    givenContactBlock({ waId: LEAD_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
    const result = await funnelRequest({ method: 'POST', path: `/funnel/conversation/${CONVERSATION_ID}/unblock`, json: {} });
    expect(result.status).toBe(200);
    expect(contactBlockDb.changes.map((change) => [change.action, change.reason, change.actor])).toStrictEqual([
      ['UNBLOCK', 'CLIENTE_MOROSO', { kind: 'PANEL', username: FUNNEL_PANEL_USER }]
    ]);
  });
});
