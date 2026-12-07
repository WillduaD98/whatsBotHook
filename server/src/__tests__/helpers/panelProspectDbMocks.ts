// BD y envíos falsos de las rutas del panel "Solicitudes por confirmar" (spec-12, proyecto vitest "panelProspectos").
// Solo existen las operaciones de Mongoose que declaró el Implementador:
// - Prospect: `find(filtro).sort().limit().lean()` y `countDocuments(filtro)` (la lista y su total), `findById(id).lean()`
//   `findOneAndUpdate(...).lean()` (la confirmación condicional) y `updateOne` (si C2 no sale, la reversa condicional
//   según spec-12 "Decisiones de WD sobre los hallazgos del Revisor"; por defecto no modifica nada).
// - Conversation: `find(filtro, proyección).lean()` (último mensaje de la lista), `findOne(filtro, proyección).lean()`
//   (ventana de 24 h) y `updateOne` (soltar la conversación del flujo).
// - CampaignTouch, CampaignKeyword (la frase que se muestra de cada llave, spec-13 P5), CoverageState y CoverageCity:
//   `find(filtro, proyección).lean()`.
// - WhatsApp (`sendText`) e historial (`saveOutgoingMessage`): el envío de C2.
// Ruta, requireAuth, Zod, service, mappers, confirmProspectVisitAndNotify y errorHandler corren REALES. Este archivo NO importa
// código de la app: el setup lo carga dentro de `vi.hoisted`, así setup y tests comparten cada `vi.fn`.
import { vi } from 'vitest';

/** messageId que "devuelve" Meta al mandar C2. */
export const OUT_C2_MESSAGE_ID = 'wamid.OUT-C2';

/** `find(...).lean()` de un modelo de apoyo de la lista. */
function createLookupModelFake() {
  const fake = {
    foundLean: vi.fn(),
    find: vi.fn((_filter: object, _projection: object) => ({ lean: fake.foundLean }))
  };
  return fake;
}

/** Modelo Prospect: la lista (find → sort → limit → lean), la búsqueda por id y la escritura condicional. */
function createProspectModelFake() {
  const fake = {
    pendingLean: vi.fn(),
    byIdLean: vi.fn(),
    confirmedLean: vi.fn(),
    limit: vi.fn((_max: number) => ({ lean: fake.pendingLean })),
    sort: vi.fn((_order: object) => ({ limit: fake.limit })),
    find: vi.fn((_filter: object) => ({ sort: fake.sort })),
    findById: vi.fn((_id: string) => ({ lean: fake.byIdLean })),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: fake.confirmedLean })),
    countDocuments: vi.fn((_filter: object) => Promise.resolve(0)),
    updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }))
  };
  return fake;
}

/** Modelo Conversation: último mensaje de la lista y de una solicitud, y soltar la conversación del flujo. */
function createConversationModelFake() {
  const fake = {
    windowsLean: vi.fn(),
    windowLean: vi.fn(),
    find: vi.fn((_filter: object, _projection: object) => ({ lean: fake.windowsLean })),
    findOne: vi.fn((_filter: object, _projection: object) => ({ lean: fake.windowLean })),
    updateOne: vi.fn()
  };
  return fake;
}

/** La frontera falsa completa. */
export const panelProspectDb = {
  prospect: createProspectModelFake(),
  conversation: createConversationModelFake(),
  campaignTouch: createLookupModelFake(),
  campaignKeyword: createLookupModelFake(),
  state: createLookupModelFake(),
  city: createLookupModelFake(),
  sendText: vi.fn(),
  saveOutgoingMessage: vi.fn()
};

/** Módulo falso de models/Prospect.ts. */
export const fakeProspectModule = { Prospect: panelProspectDb.prospect };
/** Módulo falso de models/Conversation.ts. */
export const fakeConversationModule = { Conversation: panelProspectDb.conversation };
/** Módulo falso de models/CampaignTouch.ts. */
export const fakeCampaignTouchModule = { CampaignTouch: panelProspectDb.campaignTouch };
/** Módulo falso de models/CampaignKeyword.ts. */
export const fakeCampaignKeywordModule = { CampaignKeywordModel: panelProspectDb.campaignKeyword };
/** Módulo falso de models/CoverageState.ts. */
export const fakeCoverageStateModule = { CoverageState: panelProspectDb.state };
/** Módulo falso de models/CoverageCity.ts. */
export const fakeCoverageCityModule = { CoverageCity: panelProspectDb.city };

/** Todos los `vi.fn` de la BD (sin los envíos), para revisar que un caso no la tocó. */
export function allPanelProspectDbFakes() {
  const { prospect, conversation, campaignTouch, campaignKeyword, state, city } = panelProspectDb;
  return [
    prospect.find, prospect.countDocuments, prospect.findById, prospect.findOneAndUpdate, prospect.updateOne,
    conversation.find, conversation.findOne, conversation.updateOne,
    campaignTouch.find, campaignKeyword.find, state.find, city.find
  ];
}

/** Cada caso arranca con la BD vacía (nada pendiente, nada encontrado, ninguna escritura gana) y Meta aceptando. */
export function resetPanelProspectDb(): void {
  const { prospect, conversation, campaignTouch, campaignKeyword, state, city } = panelProspectDb;
  for (const fake of [...Object.values(prospect), ...Object.values(conversation)]) fake.mockReset();
  for (const model of [campaignTouch, campaignKeyword, state, city]) for (const fake of Object.values(model)) fake.mockReset();
  prospect.pendingLean.mockResolvedValue([]);
  prospect.byIdLean.mockResolvedValue(null);
  prospect.confirmedLean.mockResolvedValue(null);
  prospect.countDocuments.mockImplementation(() => Promise.resolve(0));
  prospect.updateOne.mockImplementation(() => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }));
  conversation.windowsLean.mockResolvedValue([]);
  conversation.windowLean.mockResolvedValue(null);
  conversation.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
  for (const model of [campaignTouch, campaignKeyword, state, city]) model.foundLean.mockResolvedValue([]);
  panelProspectDb.sendText.mockReset();
  panelProspectDb.sendText.mockResolvedValue({ messages: [{ id: OUT_C2_MESSAGE_ID }] });
  panelProspectDb.saveOutgoingMessage.mockReset();
  panelProspectDb.saveOutgoingMessage.mockResolvedValue(undefined);
}
