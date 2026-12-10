// BD falsa de las lecturas del tablero del embudo que no son del embudo mismo (spec-14 A1, proyecto vitest "embudo"):
// Prospect (el nombre y el detalle de cada tarjeta), ClienteCredito (clientes cargados), Conversation (pestaña Asesor)
// y la última campaña de cada tarjeta (CampaignTouch y CampaignKeyword, spec-14 A2a). La ficha (spec-14 A5a) suma: el
// id de la conversación de cada tarjeta, "Datos del prospecto" (`Prospect.findOne`), los nombres de estado y ciudad
// (CoverageState y CoverageCity; spec-32 suma CoverageCircle) y la conversación de la persona (`Conversation.findOne` / `findById`).
// spec-35 suma las escrituras de "Bloquear" que no son del embudo: cerrar la solicitud (`Prospect.findOneAndUpdate`),
// cancelar los eventos a Meta (`updateMany`), soltar la conversación (`Conversation.updateOne`) y el mensaje neutro
// (envío de WhatsApp y su historial, `Message.create`). Los `vi.mock` están en setup/funnelRoutes.setup.ts. Este
// archivo NO importa código de la app.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import type {
  AggregateStageFixture,
  AttentionPendingRowFixture,
  CreditContactRowFixture,
  FunnelCountRowFixture,
  GivenAttentionTabInput,
  GivenContactConversationInput,
  GivenLoadedClientsInput,
  PipelineShapeInput
} from './funnelTest.types.js';

/** Nombre de la colección de prospectos que el tablero cruza en los conteos "Por confirmar" (spec-36). */
const PROSPECTS_COLLECTION = 'prospects';

/** El aggregate cruza con la colección de prospectos: es el conteo "Por confirmar" de los clientes cargados (spec-36). */
function readsProspects(input: PipelineShapeInput): boolean {
  return input.pipeline.some((stage) => JSON.stringify(stage.$lookup ?? {}).includes(`"from":"${PROSPECTS_COLLECTION}"`));
}

/**
 * Consulta encadenada `find().sort().limit().lean()` falsa, con su `countDocuments`. spec-14 A6b: la pestaña de atención
 * se lee completa (`find().sort().lean()`, sin tope); las dos formas responden `listLean`.
 */
function createSortedListFake() {
  const fake = {
    listLean: vi.fn(),
    limit: vi.fn((_max: number) => ({ lean: fake.listLean })),
    sort: vi.fn((_order: object) => ({ limit: fake.limit, lean: fake.listLean })),
    // spec-14 A5a: la misma lectura sin orden (`find({ waId: { $in } }, { _id, waId }).lean()`) da el id de cada conversación.
    refsLean: vi.fn(),
    find: vi.fn((_filter: object, _projection: object) => ({ sort: fake.sort, lean: fake.refsLean })),
    // spec-14 A5a: la ficha lee una conversación por teléfono o por id.
    oneLean: vi.fn(),
    findOne: vi.fn((_filter: object, _projection?: object) => ({ lean: () => fake.oneLean() })),
    byIdLean: vi.fn(),
    findById: vi.fn((_id: string, _projection: object) => ({ lean: fake.byIdLean })),
    countDocuments: vi.fn(),
    exists: vi.fn(),
    // spec-14 A2a: los clientes cargados que no están ya en Crédito colocado (columna y conteo) salen de un aggregate.
    aggregate: vi.fn(),
    // spec-14 A4a ronda 3: "Atendido" (`Conversation.findOneAndUpdate(...).lean()`).
    updatedLean: vi.fn(),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: fake.updatedLean })),
    // spec-35: soltar la conversación del flujo al bloquear y subir la última actividad al guardar el mensaje neutro.
    updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1 }))
  };
  return fake;
}

/** Un fake por modelo que lee el tablero. */
export const funnelBoardDb = {
  prospectNamesLean: vi.fn(),
  prospectFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.prospectNamesLean })),
  answersLean: vi.fn(),
  prospectFindOne: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.answersLean })),
  stateNamesLean: vi.fn(),
  stateFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.stateNamesLean })),
  cityNamesLean: vi.fn(),
  cityFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.cityNamesLean })),
  // spec-32: las zonas de cobertura donde cayó cada tarjeta (una sola lectura por tablero).
  circlesLean: vi.fn(),
  circleFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.circlesLean })),
  clienteCredito: createSortedListFake(),
  conversation: createSortedListFake(),
  touchesLean: vi.fn(),
  touchFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.touchesLean })),
  phrasesLean: vi.fn(),
  keywordFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.phrasesLean })),
  // spec-14 A6b: los mensajes sin responder de la pestaña de atención (una sola agregación sobre Message).
  messageAggregate: vi.fn((_pipeline: object[]) => Promise.resolve<AttentionPendingRowFixture[]>([])),
  // spec-16: el nombre y el número del CSV de créditos de cada teléfono (una sola agregación sobre Credit).
  creditAggregate: vi.fn((_pipeline: object[]) => Promise.resolve<CreditContactRowFixture[]>([])),
  // spec-17 C1b: los eventos a Meta del lead para su ficha (`find(filtro, proyección).sort().lean()`).
  metaEventsLean: vi.fn((): Promise<object[]> => Promise.resolve([])),
  metaEventSort: vi.fn((_order: object) => ({ lean: funnelBoardDb.metaEventsLean })),
  metaEventFind: vi.fn((_filter: object, _projection: object) => ({ sort: funnelBoardDb.metaEventSort })),
  // spec-35: lo que escribe "Bloquear" fuera del embudo y el mensaje neutro.
  prospectClosedLean: vi.fn(),
  prospectFindOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: funnelBoardDb.prospectClosedLean })),
  metaEventUpdateMany: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 })),
  messageCreate: vi.fn((doc: object) => Promise.resolve(doc)),
  sendText: vi.fn(),
  // spec-36: "N por confirmar" de la pestaña de atención (`Prospect.countDocuments`) y de los clientes cargados
  // (aggregate sobre ClienteCredito que cruza con los prospectos).
  prospectCountDocuments: vi.fn((_filter: object) => Promise.resolve(0)),
  // spec-44: "No cumplió condiciones" cierra la solicitud y sacarlo de ahí la reabre (escrituras condicionales).
  prospectUpdateOne: vi.fn((_filter: object, _update: object[], _options: object) => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 })),
  loadedAwaitingCountAggregate: vi.fn((_pipeline: AggregateStageFixture[]) => Promise.resolve<FunnelCountRowFixture[]>([]))
};

/** Módulo falso de models/Prospect.ts: el resumen de cada tarjeta y "Datos del prospecto" de la ficha. */
export const fakeProspectModule = {
  Prospect: {
    find: funnelBoardDb.prospectFind,
    findOne: funnelBoardDb.prospectFindOne,
    findOneAndUpdate: funnelBoardDb.prospectFindOneAndUpdate,
    countDocuments: funnelBoardDb.prospectCountDocuments,
    updateOne: funnelBoardDb.prospectUpdateOne,
    collection: { name: PROSPECTS_COLLECTION }
  }
};
/** Módulo falso de models/CoverageState.ts: los nombres de los estados. */
export const fakeCoverageStateModule = { CoverageState: { find: funnelBoardDb.stateFind } };
/** Módulo falso de models/CoverageCity.ts: los nombres de las ciudades. */
export const fakeCoverageCityModule = { CoverageCity: { find: funnelBoardDb.cityFind } };
/** Módulo falso de models/CoverageCircle.ts: el nombre y la ciudad de cada zona (spec-32). */
export const fakeCoverageCircleModule = { CoverageCircle: { find: funnelBoardDb.circleFind } };
/** Módulo falso de models/ClienteCredito.ts. */
export const fakeClienteCreditoModule = {
  ClienteCredito: {
    ...funnelBoardDb.clienteCredito,
    // spec-36: el conteo "Por confirmar" (cruza con los prospectos) va a su propio fake; la columna y el conteo de la
    // pestaña, al `aggregate` de siempre.
    aggregate: (pipeline: AggregateStageFixture[]) =>
      readsProspects({ pipeline }) ? funnelBoardDb.loadedAwaitingCountAggregate(pipeline) : funnelBoardDb.clienteCredito.aggregate(pipeline)
  }
};
/** Módulo falso de models/Conversation.ts. */
export const fakeConversationModule = { Conversation: funnelBoardDb.conversation };

/** Módulo falso de models/MetaConversionEvent.ts: los eventos a Meta de la ficha (spec-17 C1b). */
export const fakeMetaConversionEventModule = { MetaConversionEvent: { find: funnelBoardDb.metaEventFind, updateMany: funnelBoardDb.metaEventUpdateMany } };
/** Módulo falso de models/Credit.ts: el crédito de cada teléfono (spec-16). */
export const fakeCreditModule = { Credit: { aggregate: funnelBoardDb.creditAggregate } };
/** Módulo falso de models/Message.ts: los pendientes de atención (spec-14 A6b). */
export const fakeMessageModule = { Message: { aggregate: funnelBoardDb.messageAggregate, create: funnelBoardDb.messageCreate } };
/** Módulo falso de services/whatsappMessage.service.ts (spec-35: el mensaje neutro al bloquear). */
export const fakeWhatsappModule = { sendText: funnelBoardDb.sendText };
/** Módulo falso de models/CampaignTouch.ts: la última palabra de cada teléfono. */
export const fakeCampaignTouchModule = { CampaignTouch: { find: funnelBoardDb.touchFind } };
/** Módulo falso de models/CampaignKeyword.ts: la frase que se muestra de cada llave. */
export const fakeCampaignKeywordModule = { CampaignKeywordModel: { find: funnelBoardDb.keywordFind } };

/** Cada caso arranca sin prospectos, sin clientes cargados, sin conversaciones con asesor y sin campañas. */
export function resetFunnelBoardDb(): void {
  const { clienteCredito, conversation } = funnelBoardDb;
  funnelBoardDb.prospectNamesLean.mockReset();
  funnelBoardDb.prospectNamesLean.mockResolvedValue([]);
  funnelBoardDb.prospectFind.mockClear();
  funnelBoardDb.answersLean.mockReset();
  funnelBoardDb.answersLean.mockResolvedValue(null);
  for (const find of [funnelBoardDb.prospectFindOne, funnelBoardDb.stateFind, funnelBoardDb.cityFind, funnelBoardDb.circleFind]) find.mockClear();
  const leans = [funnelBoardDb.touchesLean, funnelBoardDb.phrasesLean, funnelBoardDb.stateNamesLean, funnelBoardDb.cityNamesLean, funnelBoardDb.circlesLean];
  for (const lean of leans) {
    lean.mockReset();
    lean.mockResolvedValue([]);
  }
  funnelBoardDb.touchFind.mockClear();
  funnelBoardDb.keywordFind.mockClear();
  funnelBoardDb.messageAggregate.mockReset();
  funnelBoardDb.messageAggregate.mockResolvedValue([]);
  funnelBoardDb.creditAggregate.mockReset();
  funnelBoardDb.creditAggregate.mockResolvedValue([]);
  funnelBoardDb.metaEventsLean.mockReset();
  funnelBoardDb.metaEventsLean.mockResolvedValue([]);
  funnelBoardDb.metaEventFind.mockClear();
  funnelBoardDb.metaEventSort.mockClear();
  funnelBoardDb.prospectClosedLean.mockReset();
  funnelBoardDb.prospectClosedLean.mockResolvedValue(null);
  for (const write of [funnelBoardDb.prospectFindOneAndUpdate, funnelBoardDb.metaEventUpdateMany, funnelBoardDb.messageCreate, funnelBoardDb.prospectUpdateOne]) write.mockClear();
  funnelBoardDb.sendText.mockReset();
  funnelBoardDb.sendText.mockResolvedValue('wamid.NEUTRO');
  funnelBoardDb.prospectCountDocuments.mockReset();
  funnelBoardDb.prospectCountDocuments.mockResolvedValue(0);
  funnelBoardDb.loadedAwaitingCountAggregate.mockReset();
  funnelBoardDb.loadedAwaitingCountAggregate.mockResolvedValue([]);
  for (const fake of [clienteCredito, conversation]) {
    fake.listLean.mockReset();
    fake.listLean.mockResolvedValue([]);
    fake.countDocuments.mockReset();
    fake.countDocuments.mockResolvedValue(0);
    fake.exists.mockReset();
    fake.exists.mockResolvedValue(null);
    fake.aggregate.mockReset();
    fake.aggregate.mockResolvedValue([]);
    fake.updatedLean.mockReset();
    fake.updatedLean.mockResolvedValue(null);
    fake.findOneAndUpdate.mockClear();
    fake.updateOne.mockClear();
    fake.refsLean.mockReset();
    fake.refsLean.mockResolvedValue([]);
    for (const lean of [fake.oneLean, fake.byIdLean]) {
      lean.mockReset();
      lean.mockResolvedValue(null);
    }
    fake.findOne.mockReset();
    fake.findOne.mockImplementation(() => ({ lean: () => fake.oneLean() }));
    fake.findById.mockClear();
    fake.find.mockClear();
    fake.sort.mockClear();
    fake.limit.mockClear();
  }
}

/**
 * La BD responde los clientes cargados que no están ya en Crédito colocado: a la columna (pipeline que termina en
 * `$facet`) con su total y sus teléfonos; al conteo de la pestaña (termina en `$count`), con el total.
 */
export function givenLoadedClientsNotPlaced(input: GivenLoadedClientsInput): void {
  funnelBoardDb.clienteCredito.aggregate.mockImplementation((pipeline: AggregateStageFixture[]) => {
    const last = pipeline[pipeline.length - 1] ?? {};
    if ('$facet' in last) return Promise.resolve([{ total: [{ count: input.total }], clientes: input.waIds.map((waId) => ({ waId })) }]);
    return Promise.resolve(input.total === 0 ? [] : [{ count: input.total }]);
  });
}

/**
 * La BD responde la conversación de la persona de la ficha (spec-14 A5a): la búsqueda por teléfono devuelve la
 * conversación completa; la de "Atención personalizada" (filtro con `$or`), la misma solo si está en atención. Y la
 * lectura de ids de las tarjetas la encuentra.
 */
export function givenContactConversation(input: GivenContactConversationInput): void {
  const { conversation } = funnelBoardDb;
  conversation.findOne.mockImplementation((filter: object) => ({
    lean: () => Promise.resolve('$or' in filter ? input.inAttention : input.conversation)
  }));
  conversation.refsLean.mockResolvedValue([{ _id: input.conversation._id, waId: input.conversation.waId }]);
}

/** Fecha fija de los mensajes sin responder que siembra `givenAttentionTab`. */
const PENDING_AT = new Date('2026-12-08T09:30:00.000Z');

/**
 * La BD responde la pestaña de atención (spec-14 A6b): sus conversaciones en la cola vieja (sin solicitud) y, del
 * aggregate de Message, un mensaje sin responder para cada teléfono de `withPending`.
 */
export function givenAttentionTab(input: GivenAttentionTabInput): void {
  funnelBoardDb.conversation.listLean.mockResolvedValue(
    input.waIds.map((waId) => ({ _id: new Types.ObjectId(), waId, lastUserInteractionAt: PENDING_AT }))
  );
  funnelBoardDb.messageAggregate.mockResolvedValue(
    input.withPending.map((waId) => ({ _id: waId, count: 1, oldestAt: PENDING_AT, messages: [{ at: PENDING_AT, type: 'text', text: 'hola' }] }))
  );
}
