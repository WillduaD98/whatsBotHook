// BD y envíos falsos de la confirmación de la visita desde el panel (spec-12, proyecto vitest "panelProspectos").
// Solo existen las operaciones de Mongoose que declaró el Implementador:
// - Prospect: `findById(id).lean()`, `findOneAndUpdate(...).lean()` (la confirmación condicional) y `updateOne` (si C2
//   no sale, la reversa condicional según spec-12 "Decisiones de WD sobre los hallazgos del Revisor"; por defecto no
//   modifica nada).
// - Conversation: `findOne(filtro, proyección).lean()` (ventana de 24 h) y `updateOne` (soltar la conversación del flujo).
// - CampaignTouch, CampaignKeyword, CoverageState y CoverageCity: los leía la lista de "Solicitudes por confirmar",
//   que spec-36 borró. Se quedan como frontera para fijar que ni la confirmación ni la ruta borrada los tocan.
// - WhatsApp (`sendText`) e historial (`saveOutgoingMessage`): el envío de C2.
// Ruta, requireAuth, Zod, service, mappers, confirmProspectVisitAndNotify y errorHandler corren REALES. Este archivo NO importa
// código de la app: el setup lo carga dentro de `vi.hoisted`, así setup y tests comparten cada `vi.fn`.
import { vi } from 'vitest';

/** messageId que "devuelve" Meta al mandar C2. */
export const OUT_C2_MESSAGE_ID = 'wamid.OUT-C2';

/** `find(...).lean()` de un modelo de apoyo que ya nadie de estas rutas lee (spec-36). */
function createLookupModelFake() {
  const fake = {
    foundLean: vi.fn(),
    find: vi.fn((_filter: object, _projection: object) => ({ lean: fake.foundLean }))
  };
  return fake;
}

/** Modelo Prospect: la búsqueda por id y la escritura condicional. */
function createProspectModelFake() {
  const fake = {
    byIdLean: vi.fn(),
    confirmedLean: vi.fn(),
    findById: vi.fn((_id: string) => ({ lean: fake.byIdLean })),
    findOneAndUpdate: vi.fn((_filter: object, _update: object, _options: object) => ({ lean: fake.confirmedLean })),
    updateOne: vi.fn((_filter: object, _update: object) => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }))
  };
  return fake;
}

/** Modelo Conversation: último mensaje de una solicitud y soltar la conversación del flujo. */
function createConversationModelFake() {
  const fake = {
    windowLean: vi.fn(),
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
  saveOutgoingMessage: vi.fn(),
  // spec-45: el historial de "Reagendar" (solo se crea).
  visitChangeCreate: vi.fn((doc: object) => Promise.resolve(doc))
};

/** Módulo falso de models/Prospect.ts. */
export const fakeProspectModule = { Prospect: panelProspectDb.prospect };
/** Módulo falso de models/ProspectVisitChange.ts (spec-45). */
export const fakeProspectVisitChangeModule = { ProspectVisitChange: { create: panelProspectDb.visitChangeCreate } };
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
    prospect.findById, prospect.findOneAndUpdate, prospect.updateOne,
    conversation.findOne, conversation.updateOne,
    campaignTouch.find, campaignKeyword.find, state.find, city.find
  ];
}

/** Cada caso arranca con la BD vacía (nada encontrado, ninguna escritura gana) y Meta aceptando. */
export function resetPanelProspectDb(): void {
  const { prospect, conversation, campaignTouch, campaignKeyword, state, city } = panelProspectDb;
  for (const fake of [...Object.values(prospect), ...Object.values(conversation)]) fake.mockReset();
  for (const model of [campaignTouch, campaignKeyword, state, city]) for (const fake of Object.values(model)) fake.mockReset();
  prospect.byIdLean.mockResolvedValue(null);
  prospect.confirmedLean.mockResolvedValue(null);
  prospect.updateOne.mockImplementation(() => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 }));
  conversation.windowLean.mockResolvedValue(null);
  conversation.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
  for (const model of [campaignTouch, campaignKeyword, state, city]) model.foundLean.mockResolvedValue([]);
  panelProspectDb.sendText.mockReset();
  panelProspectDb.sendText.mockResolvedValue(OUT_C2_MESSAGE_ID);
  panelProspectDb.saveOutgoingMessage.mockReset();
  panelProspectDb.saveOutgoingMessage.mockResolvedValue(undefined);
  panelProspectDb.visitChangeCreate.mockReset();
  panelProspectDb.visitChangeCreate.mockImplementation((doc: object) => Promise.resolve(doc));
}
