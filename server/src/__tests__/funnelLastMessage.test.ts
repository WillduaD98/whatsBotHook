// Quién mandó el último mensaje en las tarjetas del embudo (spec-30), piezas puras sin BD: el `$lookup` compartido con
// la lista de chats (services/conversationListPipeline.ts), el pipeline del tablero (services/funnelListPipeline.ts) y
// los mappers (mappers/funnelDto.mapper.ts). Esperados desde spec-30 (WD 2026-12-09: "me parece bien los textos que
// me pasaste. 2.- si, 3.- de momento en solicitud completa, cita agendada") y "Decisiones del inventario":
// - entrante → "CLIENT"; saliente (bot, plantilla o equipo) → "US"; `at` = la fecha del mensaje en ISO;
// - sin mensajes → la persona no sale del aggregate (null en la tarjeta);
// - no se manda el texto del mensaje (minimización, §18): el DTO solo lleva `from` y `at`.
import { describe, expect, it } from 'vitest';
import { toFunnelCardDto, toLastMessageDto, toLastMessagesByWaId } from '../mappers/funnelDto.mapper.js';
import { buildLastMessageLookup } from '../services/conversationListPipeline.js';
import { buildFunnelLastMessagePipeline } from '../services/funnelListPipeline.js';
import { LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';

const AT = new Date('2026-12-09T08:00:00.000Z');
/** El `$lookup` del último mensaje de cada conversación, igual que el de la lista de chats antes de spec-30. */
const LAST_MESSAGE_LOOKUP = {
  $lookup: {
    from: 'messages',
    let: { wa: '$waId' },
    pipeline: [
      { $match: { $expr: { $eq: ['$waId', '$$wa'] } } },
      { $sort: { createdAt: -1 } },
      { $limit: 1 },
      { $project: { _id: 0, text: 1, type: 1, direction: 1, createdAt: 1 } }
    ],
    as: '_lastMsg'
  }
};

describe('pipelines del último mensaje', () => {
  it('buildLastMessageLookup: el último mensaje de cada conversación (el mismo de la lista de chats)', () => {
    expect(buildLastMessageLookup()).toStrictEqual(LAST_MESSAGE_LOOKUP);
  });

  it('buildFunnelLastMessagePipeline: solo esos teléfonos; de su último mensaje, solo dirección y fecha; sin mensajes no sale', () => {
    expect(buildFunnelLastMessagePipeline({ waIds: ['525511111111', '525522222222'] })).toStrictEqual([
      { $match: { waId: { $in: ['525511111111', '525522222222'] } } },
      LAST_MESSAGE_LOOKUP,
      {
        $project: {
          _id: 0,
          waId: 1,
          direction: { $arrayElemAt: ['$_lastMsg.direction', 0] },
          at: { $arrayElemAt: ['$_lastMsg.createdAt', 0] }
        }
      },
      { $match: { at: { $ne: null } } }
    ]);
  });
});

describe('mappers del último mensaje', () => {
  it('toLastMessagesByWaId: dirección y fecha por teléfono', () => {
    const rows = [{ waId: '525511111111', direction: 'incoming' as const, at: AT }, { waId: '525522222222', direction: 'outgoing' as const, at: AT }];
    expect([...toLastMessagesByWaId({ rows })]).toStrictEqual([
      ['525511111111', { direction: 'incoming', at: AT }],
      ['525522222222', { direction: 'outgoing', at: AT }]
    ]);
  });

  it.each([
    { direction: 'incoming' as const, from: 'CLIENT' },
    { direction: 'outgoing' as const, from: 'US' }
  ])('toLastMessageDto: $direction → $from, con la fecha en ISO', ({ direction, from }) => {
    expect(toLastMessageDto({ lastMessage: { direction, at: AT } })).toStrictEqual({ from, at: '2026-12-09T08:00:00.000Z' });
  });

  it('toFunnelCardDto: la tarjeta lleva { from, at } y nada del texto', () => {
    const card = {
      lead: leadAt({ stage: 'SOLICITUD_COMPLETA' }), waId: LEAD_WAID, prospect: null, cityName: null, campaignKeyword: null, conversationId: null,
      conversation: null, pending: null, creditContact: null, lastMessage: { direction: 'incoming' as const, at: AT }, coverage: null, block: null, blockAttention: null, lastUserInteractionAt: null
    };
    const dto = toFunnelCardDto({ card, now: AT, withPendingMessages: false });
    expect(dto.lastMessage).toStrictEqual({ from: 'CLIENT', at: '2026-12-09T08:00:00.000Z' });
  });
});
