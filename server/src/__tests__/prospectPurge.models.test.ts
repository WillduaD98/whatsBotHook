// Modelos que toca la limpieza de prospectos inactivos (spec-34), sin BD: se lee el schema. Esperados desde el spec:
// - ProspectArchive: un registro anónimo por persona borrada, con la conversación como clave única; NO guarda nombre,
//   teléfono, waId, fotos, conversación ni coordenadas (D3: sí hasBusiness, businessAge, isMainActivity y openDays);
// - WebhookEvent: Mongo borra todos los eventos a los 30 días de recibidos (TTL sobre createdAt, D5), sin perder la
//   cola del worker ni el dedupe por messageId;
// - Conversation: `lastTeamMessageAt` y `purgeClaimedUntil` en null por defecto; índice por última actividad del cliente.
import { describe, expect, it } from 'vitest';
import { Conversation } from '../models/Conversation.js';
import { ProspectArchive } from '../models/ProspectArchive.js';
import { WebhookEvent } from '../models/WebhookEvent.js';

describe('ProspectArchive · el registro anónimo', () => {
  const { schema } = ProspectArchive;

  it('solo los campos del registro (más los de Mongoose); nada que identifique a la persona', () => {
    expect(Object.keys(schema.paths).sort()).toStrictEqual([
      '__v', '_id', 'amount', 'arrivedAt', 'businessAge', 'businessDescription', 'cityName', 'conversationId', 'coverageKind',
      'firstCampaignKeyword', 'flags', 'funnelStage', 'hasBusiness', 'isMainActivity', 'lastActivityAt', 'lastCampaignKeyword',
      'lostReason', 'openDays', 'origin', 'prospectOutcome', 'prospectStep', 'purgedAt', 'stageBeforeLost', 'stateName',
      'termWeeks', 'weeklyPayment', 'zoneName'
    ]);
  });

  it('la conversación es la clave: obligatoria y única (dos corridas no duplican)', () => {
    expect([schema.path('conversationId').options.required, schema.path('conversationId').options.unique]).toStrictEqual([true, true]);
  });

  it('origen: anuncio, palabra de campaña o directo', () => {
    expect(schema.path('origin').options.enum).toStrictEqual(['AD', 'CAMPAIGN', 'DIRECT']);
  });
});

describe('WebhookEvent · caducidad a los 30 días', () => {
  const indexes = WebhookEvent.schema.indexes();

  it('índice TTL sobre createdAt: 30 días (2 592 000 s)', () => {
    expect(indexes).toContainEqual([{ createdAt: 1 }, expect.objectContaining({ expireAfterSeconds: 2592000 })]);
  });

  it('se conservan la cola del worker y el dedupe por messageId', () => {
    expect(indexes).toContainEqual([{ waId: 1, status: 1, _id: 1 }, expect.not.objectContaining({ expireAfterSeconds: expect.anything() })]);
    expect(indexes).toContainEqual([{ messageId: 1 }, expect.objectContaining({ unique: true, partialFilterExpression: { messageId: { $exists: true, $ne: null } } })]);
  });
});

describe('Conversation · campos de la limpieza', () => {
  const { schema } = Conversation;

  it('lastTeamMessageAt y purgeClaimedUntil: fecha, null por defecto', () => {
    const fields = ['lastTeamMessageAt', 'purgeClaimedUntil'].map((field) => [schema.path(field).instance, schema.path(field).options.default]);
    expect(fields).toStrictEqual([['Date', null], ['Date', null]]);
  });

  it('índice por la última actividad del cliente', () => {
    expect(schema.indexes()).toContainEqual([{ lastUserInteractionAt: 1 }, expect.anything()]);
  });
});
