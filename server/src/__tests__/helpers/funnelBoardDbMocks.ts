// BD falsa de las lecturas del tablero del embudo que no son del embudo mismo (spec-14 A1, proyecto vitest "embudo"):
// Prospect (el nombre y el detalle de cada tarjeta), ClienteCredito (clientes cargados), Conversation (pestaña Asesor)
// y la última campaña de cada tarjeta (CampaignTouch y CampaignKeyword, spec-14 A2a). Los
// `vi.mock` están en setup/funnelRoutes.setup.ts. Este archivo NO importa código de la app.
import { vi } from 'vitest';
import type { AggregateStageFixture, GivenLoadedClientsInput } from './funnelTest.types.js';

/** Consulta encadenada `find().sort().limit().lean()` falsa, con su `countDocuments`. */
function createSortedListFake() {
  const fake = {
    listLean: vi.fn(),
    limit: vi.fn((_max: number) => ({ lean: fake.listLean })),
    sort: vi.fn((_order: object) => ({ limit: fake.limit })),
    find: vi.fn((_filter: object, _projection: object) => ({ sort: fake.sort })),
    countDocuments: vi.fn(),
    exists: vi.fn(),
    // spec-14 A2a: los clientes cargados que no están ya en Crédito colocado (columna y conteo) salen de un aggregate.
    aggregate: vi.fn(),
    // spec-14 A4a ronda 3: "Atendido" (`Conversation.findOneAndUpdate(...).lean()`).
    updatedLean: vi.fn(),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: fake.updatedLean }))
  };
  return fake;
}

/** Un fake por modelo que lee el tablero. */
export const funnelBoardDb = {
  prospectNamesLean: vi.fn(),
  prospectFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.prospectNamesLean })),
  clienteCredito: createSortedListFake(),
  conversation: createSortedListFake(),
  touchesLean: vi.fn(),
  touchFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.touchesLean })),
  phrasesLean: vi.fn(),
  keywordFind: vi.fn((_filter: object, _projection: object) => ({ lean: funnelBoardDb.phrasesLean }))
};

/** Módulo falso de models/Prospect.ts: solo el nombre de cada tarjeta. */
export const fakeProspectModule = { Prospect: { find: funnelBoardDb.prospectFind } };
/** Módulo falso de models/ClienteCredito.ts. */
export const fakeClienteCreditoModule = { ClienteCredito: funnelBoardDb.clienteCredito };
/** Módulo falso de models/Conversation.ts. */
export const fakeConversationModule = { Conversation: funnelBoardDb.conversation };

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
  for (const lean of [funnelBoardDb.touchesLean, funnelBoardDb.phrasesLean]) {
    lean.mockReset();
    lean.mockResolvedValue([]);
  }
  funnelBoardDb.touchFind.mockClear();
  funnelBoardDb.keywordFind.mockClear();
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
