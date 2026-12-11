// Lo que pasa al bloquear desde la ficha (spec-35, POST /api/funnel/:id/block), fuera del bloqueo mismo, y el sello en
// el tablero y en el aviso de morosos detectados. Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts
// (con el envío de WhatsApp falso); router, flows, services y mappers corren reales. Esperados desde el spec:
// - "Aprobado por WD" 2: la visita o solicitud por confirmar se cancela y sale de "Por confirmar"; "Conductas
//   declaradas" (2): solo una CITA_CONFIRMADA de hoy (México) en adelante; una pasada se queda;
// - "Decisiones de WD" 2: si se canceló una visita ya confirmada, el cliente recibe UNA vez el mensaje neutro literal,
//   que cuenta para el tope de 24 h; si el envío falla, log sin PII y el bloqueo se queda; "Conductas declaradas" (3,
//   retirado): sale por el número por omisión;
// - punto 4: los eventos PENDING a Meta pasan a CANCELLED; "Decisiones del inventario": si ya estaba en Perdido con
//   otro motivo, el motivo cambia, `stageBeforeLost` se conserva y queda otra entrada en el historial;
// - "Reglas de seguridad": la nota no sale en logs; los logs llevan el motivo, sin teléfono;
// - "Bordes de Tests": el aviso de morosos detectados muestra los de los últimos 7 días.
import { describe, expect, it, vi } from 'vitest';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';
import type { GivenLeadForBlockInput } from './helpers/contactBlockTest.types.js';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import { loggedInfoLines, loggedLinesAt } from './helpers/loggedLines.js';

/** 12:00 en México del 9 de diciembre. */
const NOW = new Date('2026-12-09T18:00:00.000Z');
const BLOCK_PATH = `/funnel/${LEAD_ID}/block`;
const NEUTRAL_TEXT = 'Por el momento no podemos continuar con tu solicitud. Gracias por tu interés.';
const NOTE = 'Debe 3 pagos del crédito 000123';

/** La persona del embudo antes del bloqueo y como la lee la ficha después; el reloj en NOW. */
function givenLeadForBlock(input: GivenLeadForBlockInput): void {
  funnelDb.leadByIdLean.mockResolvedValueOnce(input.before).mockResolvedValueOnce(input.after);
  funnelDb.leadFoundLean.mockResolvedValue(input.before);
  funnelDb.leadUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
}

/** Bloquea por fraude a quien está en CITA_AGENDADA (su visita se confirmó). */
function blockScheduledLead() {
  givenLeadForBlock({ before: leadAt({ stage: 'CITA_AGENDADA' }), after: leadAt({ stage: 'PERDIDO', lostReason: 'SOSPECHA_FRAUDE', stageBeforeLost: 'CITA_AGENDADA' }) });
  return funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'SOSPECHA_FRAUDE', note: NOTE } });
}

describe('"Bloquear" · la solicitud y la visita', () => {
  it('cierra la solicitud en curso, por confirmar o con visita de hoy en adelante (México) como BLOQUEADO', async () => {
    await blockScheduledLead();
    expect(funnelBoardDb.prospectFindOneAndUpdate.mock.calls).toStrictEqual([[
      {
        waId: LEAD_WAID,
        $or: [{ outcome: { $in: ['EN_CURSO', 'POR_CONFIRMAR'] } }, { outcome: 'CITA_CONFIRMADA', visitDate: { $gte: '2026-12-09' } }]
      },
      { $set: { step: 'DONE', outcome: 'BLOQUEADO', finishedAt: NOW } },
      { returnDocument: 'before', projection: { outcome: 1 } }
    ]]);
  });

  it('tenía la visita confirmada → recibe UNA vez el mensaje neutro, por el número por omisión, y cuenta para las 24 h', async () => {
    funnelBoardDb.prospectClosedLean.mockResolvedValue({ outcome: 'CITA_CONFIRMADA' });
    const result = await blockScheduledLead();
    expect(result.status).toBe(200);
    expect(funnelBoardDb.sendText.mock.calls).toStrictEqual([[{ to: LEAD_WAID, text: NEUTRAL_TEXT, senderPhoneNumberId: undefined }]]);
    expect(funnelBoardDb.messageCreate.mock.calls.map(([doc]) => Reflect.get(doc, 'text'))).toStrictEqual([NEUTRAL_TEXT]);
    expect(storedContactBlock({ waId: LEAD_WAID })?.lastNeutralReplyAt).toStrictEqual(NOW);
  });

  it.each([
    ['solicitud por confirmar', { outcome: 'POR_CONFIRMAR' }],
    ['solicitud en curso', { outcome: 'EN_CURSO' }],
    ['nada que cerrar (visita pasada o sin solicitud)', null]
  ])('%s → no se le manda nada', async (_label, closed) => {
    funnelBoardDb.prospectClosedLean.mockResolvedValue(closed);
    await blockScheduledLead();
    expect([funnelBoardDb.sendText.mock.calls, storedContactBlock({ waId: LEAD_WAID })?.lastNeutralReplyAt]).toStrictEqual([[], null]);
  });

  it('falla el envío del mensaje neutro → 200, el bloqueo se queda; warn sin teléfono ni nota', async () => {
    funnelBoardDb.prospectClosedLean.mockResolvedValue({ outcome: 'CITA_CONFIRMADA' });
    funnelBoardDb.sendText.mockRejectedValue(new Error('Graph 500'));
    const result = await blockScheduledLead();
    expect([result.status, storedContactBlock({ waId: LEAD_WAID })?.active]).toStrictEqual([200, true]);
    const warnings = loggedLinesAt({ level: 'warn' });
    expect(warnings.map((line) => [line.module, line.message])).toStrictEqual([
      ['contact-block', 'No se mandó el mensaje neutro de la visita cancelada; el bloqueo sigue']
    ]);
    expect(JSON.stringify(warnings)).not.toMatch(/5512345678|Debe 3 pagos/);
  });
});

describe('"Bloquear" · Meta, conversación, embudo y logs', () => {
  it('los eventos PENDING a Meta de su teléfono (52 y 521) pasan a CANCELLED; los enviados no se tocan', async () => {
    await blockScheduledLead();
    expect(funnelBoardDb.metaEventUpdateMany.mock.calls).toStrictEqual([[
      { waId: { $in: [LEAD_WAID, '5215512345678'] }, status: 'PENDING' },
      { $set: { status: 'CANCELLED' } }
    ]]);
  });

  it('su conversación sale del flujo de solicitud (solo si estaba en él)', async () => {
    await blockScheduledLead();
    expect(funnelBoardDb.conversation.updateOne.mock.calls).toStrictEqual([[
      { waId: LEAD_WAID, stage: 'PROSPECTO' },
      { $set: { stage: 'start', lastIntent: 'SALUDO' } }
    ]]);
  });

  it('ya estaba en Perdido por otro motivo → cambia al del bloqueo, conserva la etapa de antes y suma historial', async () => {
    const before = leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' });
    givenLeadForBlock({ before, after: leadAt({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'CITA_AGENDADA' }) });
    await funnelRequest({ method: 'POST', path: BLOCK_PATH, json: { reason: 'CLIENTE_MOROSO' } });
    expect(funnelDb.leadUpdateOne.mock.calls).toStrictEqual([[
      { _id: before._id, stage: 'PERDIDO', lostReason: 'DESISTIO' },
      { $set: { stage: 'PERDIDO', stageEnteredAt: NOW, lostReason: 'CLIENTE_MOROSO' } }
    ]]);
    expect(funnelDb.historyCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, from: 'PERDIDO', to: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', actor: { kind: 'PANEL', username: 'panel-embudo' }, at: NOW
    }]]);
  });

  it('el log del bloqueo lleva el motivo y de dónde vino; ninguna línea lleva la nota ni el teléfono', async () => {
    await blockScheduledLead();
    const blockLines = loggedInfoLines().filter((line) => line.module === 'contact-block');
    expect(blockLines.map(({ message, reason, source }) => ({ message, reason, source }))).toStrictEqual([
      { message: 'Contacto bloqueado desde el panel', reason: 'SOSPECHA_FRAUDE', source: 'PANEL' }
    ]);
    const everyLine = JSON.stringify([...loggedInfoLines(), ...loggedLinesAt({ level: 'warn' }), ...loggedLinesAt({ level: 'error' })]);
    expect(everyLine).not.toMatch(/5512345678|Debe 3 pagos/);
  });
});

describe('el sello en el tablero y el aviso de morosos detectados', () => {
  it('GET /api/funnel?tab=perdidos → la tarjeta bloqueada lleva su sello y ningún movimiento', async () => {
    // La persona guardada con 521; el bloqueo, en el formato interno (como lo guarda la app).
    const lost = { ...leadAt({ stage: 'PERDIDO', lostReason: 'CLIENTE_MOROSO', stageBeforeLost: 'CALIFICANDO' }), waId: '5215512345678' };
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CLIENTE_MOROSO', count: 1, leads: [lost] }]);
    givenContactBlock({ waId: LEAD_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date('2026-12-08T15:00:00.000Z') });
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' });
    const column = JSON.parse(result.text).columns.find((candidate: { key: string }) => candidate.key === 'CLIENTE_MOROSO');
    expect(column.items.map((card: object) => [Reflect.get(card, 'allowedMoves'), Reflect.get(card, 'block')])).toStrictEqual([
      [[], { reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: '2026-12-08T15:00:00.000Z' }]
    ]);
  });

  it('GET /api/funnel-blocks/auto-notice → solo los que bloqueó la detección (no los del panel), con su tarjeta', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    givenContactBlock({ waId: LEAD_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date('2026-12-09T15:00:00.000Z') });
    givenContactBlock({ waId: '525598765432', reason: 'SOSPECHA_FRAUDE', source: 'PANEL', blockedAt: new Date('2026-12-09T16:00:00.000Z') });
    const result = await funnelRequest({ method: 'GET', path: '/funnel-blocks/auto-notice' });
    expect(result.status).toBe(200);
    const body = JSON.parse(result.text);
    // spec-35 ronda 3 (cambio declarado): cada elemento del aviso lleva la acción y su tarjeta.
    expect([body.total, body.items.map(({ action, card }: { action: string; card: object }) => [action, Reflect.get(card, 'waId'), Reflect.get(card, 'block')])]).toStrictEqual([
      1, [['BLOCK', LEAD_WAID, { reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: '2026-12-09T15:00:00.000Z' }]]
    ]);
    expect(contactBlockDb.changes).toStrictEqual([]);
  });

  // "Bordes de Tests" (Arquitecto): el aviso muestra los de los últimos 7 días.
  it.each([
    { label: 'detectado hace 7 días exactos', blockedAt: '2026-12-02T18:00:00.000Z', total: 1 },
    { label: 'detectado hace 7 días y 1 ms', blockedAt: '2026-12-02T17:59:59.999Z', total: 0 }
  ])('aviso de morosos: $label → total $total', async ({ blockedAt, total }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    givenContactBlock({ waId: LEAD_WAID, reason: 'CLIENTE_MOROSO', source: 'AUTO', blockedAt: new Date(blockedAt) });
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: '/funnel-blocks/auto-notice' })).text);
    expect([body.total, body.items.length]).toStrictEqual([total, total]);
  });
});
