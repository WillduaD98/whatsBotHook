// Quién mandó el último mensaje en las tarjetas del tablero, por HTTP: GET /api/funnel?tab=… (spec-30). Frontera
// falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts; router de /api, requireAuth, services, mappers y
// errorHandler corren reales. Esperados desde spec-30 (WD 2026-12-09: "3.- de momento en solicitud completa, cita
// agendada") y su "Aclaración" (Arquitecto, a pregunta de Tests):
// - solo las tarjetas de "Solicitud completa" y "Cita agendada" del tablero de prospectos llevan `lastMessage`
//   ({ from: CLIENT | US, at ISO }); sin mensajes, null;
// - las demás columnas, las pestañas Perdidos, Clientes y "Atención personalizada" (aunque la persona esté en una de
//   esas etapas) van en null, y sus teléfonos no se consultan;
// - una sola consulta (`Conversation.aggregate`) para todo el tablero; ninguna si esas dos columnas están vacías.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_WAID, leadAt, leadOf } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { BoardLastMessageSummary, BoardResponseFixture, ColumnsOfInput } from './helpers/funnelTest.types.js';

const CLIENT_LAST = '525511111111';
const US_LAST = '525522222222';
const NO_MESSAGES = '525533333333';
const QUALIFYING = '525544444444';
const CLIENT_AT = new Date('2026-12-09T08:00:00.000Z');
const US_AT = new Date('2026-12-07T08:00:00.000Z');

/** Las tarjetas de la respuesta como [teléfono, lastMessage], en el orden de las columnas. */
function lastMessagesOf(input: ColumnsOfInput): BoardLastMessageSummary[] {
  const body: BoardResponseFixture = JSON.parse(input.text);
  return body.columns.flatMap((column) => column.items.map((item): BoardLastMessageSummary => [item.waId, item.lastMessage]));
}


describe('GET /api/funnel?tab=prospectos · último mensaje en las tarjetas (spec-30)', () => {
  it('Solicitud completa y Cita agendada → CLIENT, US o null; las demás columnas null; una sola consulta, solo con esos teléfonos', async () => {
    funnelDb.leadAggregate.mockResolvedValue([
      { _id: 'CALIFICANDO', count: 1, leads: [leadOf({ waId: QUALIFYING, stage: 'CALIFICANDO' })] },
      { _id: 'SOLICITUD_COMPLETA', count: 1, leads: [leadOf({ waId: CLIENT_LAST, stage: 'SOLICITUD_COMPLETA' })] },
      { _id: 'CITA_AGENDADA', count: 2, leads: [leadOf({ waId: US_LAST, stage: 'CITA_AGENDADA' }), leadOf({ waId: NO_MESSAGES, stage: 'CITA_AGENDADA' })] }
    ]);
    // Quien nunca escribió no sale del aggregate (`$match: { at: { $ne: null } }`).
    funnelBoardDb.conversation.aggregate.mockResolvedValue([
      { waId: CLIENT_LAST, direction: 'incoming', at: CLIENT_AT },
      { waId: US_LAST, direction: 'outgoing', at: US_AT }
    ]);

    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });

    expect(lastMessagesOf({ text: result.text })).toStrictEqual([
      [QUALIFYING, null],
      [CLIENT_LAST, { from: 'CLIENT', at: '2026-12-09T08:00:00.000Z' }],
      [US_LAST, { from: 'US', at: '2026-12-07T08:00:00.000Z' }],
      [NO_MESSAGES, null]
    ]);
    expect(funnelBoardDb.conversation.aggregate).toHaveBeenCalledTimes(1);
    expect(funnelBoardDb.conversation.aggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { waId: { $in: [CLIENT_LAST, US_LAST, NO_MESSAGES] } } });
  });

  it('sin tarjetas en Solicitud completa ni Cita agendada → no consulta mensajes; todas en null', async () => {
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CALIFICANDO', count: 1, leads: [leadAt({ stage: 'CALIFICANDO' })] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    expect(lastMessagesOf({ text: result.text })).toStrictEqual([[LEAD_WAID, null]]);
    expect(funnelBoardDb.conversation.aggregate).not.toHaveBeenCalled();
  });
});

describe('GET /api/funnel?tab=… · las otras pestañas no llevan último mensaje (spec-30, Aclaración)', () => {
  it('Perdidos → null y sin consultar mensajes', async () => {
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'NO_CONTESTA', count: 1, leads: [leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'CITA_AGENDADA' })] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' });
    expect(lastMessagesOf({ text: result.text })).toStrictEqual([[LEAD_WAID, null]]);
    expect(funnelBoardDb.conversation.aggregate).not.toHaveBeenCalled();
  });

  it('Clientes → null y sin consultar mensajes', async () => {
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CREDITO_COLOCADO', count: 1, leads: [leadAt({ stage: 'CREDITO_COLOCADO' })] }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(lastMessagesOf({ text: result.text })).toStrictEqual([[LEAD_WAID, null]]);
    expect(funnelBoardDb.conversation.aggregate).not.toHaveBeenCalled();
  });

  it('Atención personalizada, con la persona en Solicitud completa → null y sin consultar mensajes', async () => {
    funnelBoardDb.conversation.listLean.mockResolvedValue([{ _id: new Types.ObjectId(), waId: LEAD_WAID, lastUserInteractionAt: CLIENT_AT }]);
    funnelDb.leadsLean.mockResolvedValue([leadAt({ stage: 'SOLICITUD_COMPLETA' })]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=asesor' });
    expect(lastMessagesOf({ text: result.text })).toStrictEqual([[LEAD_WAID, null]]);
    expect(funnelBoardDb.conversation.aggregate).not.toHaveBeenCalled();
  });
});
