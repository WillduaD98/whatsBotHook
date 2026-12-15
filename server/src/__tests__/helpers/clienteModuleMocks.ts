// Frontera falsa de los tests del módulo de clientes (spec-05 Fase 1b) y, desde spec-08, de los controllers del panel
// que se quedan (mensajes y conversaciones) y de los flows de asesor y menú principal: modelos de Mongo (Conversation,
// Message, Credit, ClienteCredito, PaymentProof), envío de WhatsApp, config, uploads en un tmp dir (imágenes de los niveles) y
// pausas. Los services y flows corren REALES encima. Este archivo NO importa código de la app: cada test lo carga dentro de `vi.hoisted` y sus
// fábricas de `vi.mock` usan esta misma instancia.
import { Types } from 'mongoose';
import { vi } from 'vitest';
import { chatFind, chatFindOne, resetChatMessages } from './chatMessageStore.js';
import { tmpUploadsPaths } from './tmpUploads.js';
import type {
  ClienteMockedModule,
  ClienteMockedModuleInput,
  ConversationUpdate,
  CreditMatchesPhoneInput,
  FakeCatalogInput,
  FakeFilter,
  FakePaymentProofQuery,
  PersistedMessageInput,
  PersistedOutgoingMessage,
  SavedOutgoingMessage
} from './clienteModule.types.js';

/** Config que leen los flows (`env`); `CONTACTO_TEL` se cambia por caso. */
export const testEnv = {
  CONTACTO_TEL: '',
  PHONE_NUMBER_ID: 'test-phone-number-id',
  // requireAuth real de las rutas del panel (spec-08) verifica el token con este secreto.
  JWT_SECRET: 'test-jwt-secret-clientes'
};

/** `config/paths` con uploads en un tmp dir: la copia del header de las plantillas nunca cae en el repo. */
export const tmpUploads = tmpUploadsPaths({ prefix: 'clientes-uploads-' });

/** messageId que "devuelve" Meta por tipo de envío. */
export const OUT_IDS = { text: 'wamid.OUT-TEXT', buttons: 'wamid.OUT-BUTTONS', list: 'wamid.OUT-LIST', template: 'wamid.OUT-TEMPLATE' } as const;

/** Un `vi.fn` por operación de frontera. */
export const clienteMocks = {
  sendText: vi.fn(),
  sendButtons: vi.fn(),
  sendList: vi.fn(),
  sendTemplate: vi.fn(),
  uploadImageMedia: vi.fn(),
  // Plantilla del ejemplo de comprobante que manda el panel (spec-08); los recordatorios de pago van por `sendTemplate`
  // con el nombre de su plantilla (spec-34).
  sendTemplateEjemploComprobantePago: vi.fn(),
  // Lista de chats del panel (spec-08): `Conversation.aggregate(pipeline)`.
  conversationAggregate: vi.fn(),
  conversationFindOne: vi.fn((_filter: FakeFilter) => Promise.resolve(null)),
  // `null` cuando la conversación no existe (como Mongo).
  conversationFindOneAndUpdate: vi.fn((_filter: FakeFilter, _update: ConversationUpdate, _options?: FakeFilter) =>
    Promise.resolve<object | null>({})
  ),
  conversationUpdateOne: vi.fn(),
  messageCreate: vi.fn((doc: SavedOutgoingMessage): Promise<PersistedOutgoingMessage> => Promise.resolve(doc)),
  creditFindOne: vi.fn(),
  // Nombres de los créditos de las citas (spec-08): `Credit.find(filter).select(campos).lean()`.
  creditFind: vi.fn((_filter: FakeFilter) => undefined),
  creditSelect: vi.fn((_fields: string) => undefined),
  creditLean: vi.fn((): Promise<unknown[]> => Promise.resolve([])),
  // spec-16: el crédito (nombre y número) de varios teléfonos a la vez, `Credit.aggregate(pipeline)`.
  creditAggregate: vi.fn((_pipeline: object[]): Promise<unknown[]> => Promise.resolve([])),
  // spec-37: los teléfonos de un crédito (`Credit.find(filtro, proyección).lean()`) y cuáles créditos están activos
  // (`Credit.distinct('numeroCredito', filtro)`).
  creditPhonesLean: vi.fn((_filter: FakeFilter): Promise<unknown[]> => Promise.resolve([])),
  creditDistinct: vi.fn((_field: string, _filter: FakeFilter): Promise<string[]> => Promise.resolve([])),
  // Citas de renovación del panel (spec-08): `RenovacionCita.find(filter).sort(sort).limit(n).lean()`.
  renovacionCitaFind: vi.fn((_filter: FakeFilter) => undefined),
  renovacionCitaSort: vi.fn((_sort: FakeFilter) => undefined),
  renovacionCitaLimit: vi.fn((_count: number) => undefined),
  renovacionCitaLean: vi.fn((): Promise<unknown[]> => Promise.resolve([])),
  // Cita que agenda el flujo de renovación: `RenovacionCita.findOneAndUpdate(filtro, update, opciones)` (upsert).
  renovacionCitaFindOneAndUpdate: vi.fn(),
  /** spec-55 E3a: la cita por id (`findById().lean()`) antes de cambiar su estado; `null` = no existe. */
  renovacionCitaFindById: vi.fn(),
  /** spec-55 E3c: la cita abierta o la del slot (`findOne`); `null` = ninguna. */
  renovacionCitaFindOne: vi.fn(),
  // spec-11: toda entrada a asesor cierra el prospecto en curso (`Prospect.updateOne`, PASO_A_PERSONA).
  prospectUpdateOne: vi.fn(),
  // spec-14 A4a: la atención personalizada busca el nombre del prospecto (`Prospect.findOne().lean()`).
  prospectFindOne: vi.fn(),
  clienteCreditoFindOne: vi.fn(),
  /** spec-55 E1: ¿algún perfil tiene ese nivel? (`exists`: el `_id` o `null`). */
  clienteCreditoExists: vi.fn(),
  clienteCreditoBulkWrite: vi.fn(),
  // spec-41: corregir el teléfono de un crédito escribe el crédito, su perfil del piloto y el registro de quién y cuándo.
  creditUpdateOne: vi.fn((_filter: FakeFilter, _update: FakeFilter) => Promise.resolve({ acknowledged: true, matchedCount: 1, modifiedCount: 1 })),
  clienteCreditoUpdateOne: vi.fn((_filter: FakeFilter, _update: FakeFilter) => Promise.resolve({ acknowledged: true, matchedCount: 0, modifiedCount: 0 })),
  creditPhoneChangeCreate: vi.fn((doc: FakeFilter) => Promise.resolve(doc)),
  paymentProofCreate: vi.fn(),
  paymentProofFindOneAndUpdate: vi.fn(),
  // Listado del panel (spec-05 E4): `find(filter).sort().skip().limit().lean()` y `countDocuments(filter)`.
  paymentProofFind: vi.fn((_filter: FakeFilter) => undefined),
  paymentProofSort: vi.fn((_sort: FakeFilter) => undefined),
  paymentProofSkip: vi.fn((_count: number) => undefined),
  paymentProofLimit: vi.fn((_count: number) => undefined),
  paymentProofLean: vi.fn(),
  paymentProofCountDocuments: vi.fn(),
  // Revisión del asesor (spec-05 E4) y "Descartar" (spec-40): `findOneAndUpdate({ _id, status… }, update).lean()`
  // condicionada a su estado. La revisión devuelve el documento ANTERIOR; descartar, el nuevo (`returnDocument: 'after'`).
  paymentProofWriteById: vi.fn((_filter: FakeFilter, _update: FakeFilter, _options?: FakeFilter): Promise<object | null> => Promise.resolve(null)),
  paymentProofExists: vi.fn((_filter: FakeFilter): Promise<object | null> => Promise.resolve(null)),
  // spec-19: el comprobante leído antes de rechazarlo (`findById().lean()`) y el rechazado del botón (`findOne().lean()`).
  paymentProofFindById: vi.fn((_id: string): Promise<object | null> => Promise.resolve(null)),
  paymentProofFindOne: vi.fn((_filter: FakeFilter): Promise<object | null> => Promise.resolve(null)),
  sleep: vi.fn()
};

/** Consulta encadenada de `PaymentProof.find(...)`: registra sort/skip/limit y `lean()` responde lo del caso. */
function paymentProofQuery(): FakePaymentProofQuery {
  const m = clienteMocks;
  const query: FakePaymentProofQuery = {
    sort: (sort) => {
      m.paymentProofSort(sort);
      return query;
    },
    skip: (count) => {
      m.paymentProofSkip(count);
      return query;
    },
    limit: (count) => {
      m.paymentProofLimit(count);
      return query;
    },
    lean: () => m.paymentProofLean()
  };
  return query;
}

/**
 * Exports de WhatsApp que se sustituyen (envíos del bot y plantillas que manda el panel). Desde spec-34 viven en tres
 * módulos (whatsappMessage, whatsappTemplates y whatsappMediaUpload); el setup aplica estos mismos a los tres.
 */
function whatsappOverrides(): Record<string, unknown> {
  const m = clienteMocks;
  return {
    sendText: m.sendText,
    sendButtons: m.sendButtons,
    sendList: m.sendList,
    sendTemplate: m.sendTemplate,
    uploadImageMedia: m.uploadImageMedia,
    sendTemplateEjemploComprobantePago: m.sendTemplateEjemploComprobantePago
  };
}

/** `PaymentProof` falso: alta, revisión y el listado encadenado del panel. */
function paymentProofOverrides(): Record<string, unknown> {
  const m = clienteMocks;
  return {
    PaymentProof: {
      create: m.paymentProofCreate,
      // spec-40: la revisión y "Descartar" escriben por su `_id` exacto (condicionadas a su estado) y leen con
      // `.lean()`; el alta de un comprobante nuevo regresa el pendiente anterior (filtro por `waId` y `_id: { $ne }`)
      // sin `.lean()`.
      findOneAndUpdate: (filter: FakeFilter, update: FakeFilter, options?: FakeFilter) =>
        typeof filter._id === 'string'
          ? { lean: () => (options === undefined ? m.paymentProofWriteById(filter, update) : m.paymentProofWriteById(filter, update, options)) }
          : m.paymentProofFindOneAndUpdate(filter, update, options),
      // spec-40: si la escritura condicionada no escribió, ¿existe? (409 si sí, 404 si no).
      exists: m.paymentProofExists,
      find: (filter: FakeFilter) => {
        m.paymentProofFind(filter);
        return paymentProofQuery();
      },
      countDocuments: m.paymentProofCountDocuments,
      findById: (id: string) => ({ lean: () => m.paymentProofFindById(id) }),
      findOne: (filter: FakeFilter) => ({ lean: () => m.paymentProofFindOne(filter) })
    }
  };
}

/** `RenovacionCita` falso: el listado del panel registra filtro, orden y tope; `lean()` responde lo del caso. */
function renovacionCitaOverrides(): Record<string, unknown> {
  const m = clienteMocks;
  return {
    RenewalAppointment: {
      // El alta del bot espera la promesa; el cambio de fecha del cliente (spec-55 E3c) lee con `.lean()`.
      findOneAndUpdate: (filter: FakeFilter, update: FakeFilter, options?: FakeFilter) => {
        const result = m.renovacionCitaFindOneAndUpdate(filter, update, options);
        return Object.assign(Promise.resolve(result), { lean: () => Promise.resolve(result) });
      },
      findById: (id: string) => ({ lean: () => m.renovacionCitaFindById(id) }),
      // spec-55 E3c: la cita abierta del cliente (`findOne().sort().lean()`) y la del slot (`findOne().lean()`).
      findOne: (filter: FakeFilter) => ({
        lean: () => m.renovacionCitaFindOne(filter),
        sort: (_sort: FakeFilter) => ({ lean: () => m.renovacionCitaFindOne(filter) })
      }),
      find: (filter: FakeFilter) => {
        m.renovacionCitaFind(filter);
        return {
          sort: (sort: FakeFilter) => {
            m.renovacionCitaSort(sort);
            return {
              limit: (count: number) => {
                m.renovacionCitaLimit(count);
                return { lean: m.renovacionCitaLean };
              }
            };
          }
        };
      }
    }
  };
}

/** Overrides de cada módulo aislado (el resto de sus exports queda real), uno por módulo de frontera. */
const MODULE_OVERRIDES: Record<ClienteMockedModule, () => Record<string, unknown>> = {
  env: () => ({ env: testEnv }),
  whatsapp: whatsappOverrides,
  conversation: () => ({
    Conversation: {
      findOne: (filter: FakeFilter) => ({ select: () => clienteMocks.conversationFindOne(filter) }),
      findOneAndUpdate: clienteMocks.conversationFindOneAndUpdate,
      updateOne: clienteMocks.conversationUpdateOne,
      aggregate: clienteMocks.conversationAggregate
    }
  }),
  message: () => ({
    Message: {
      create: clienteMocks.messageCreate,
      // Historial del chat por páginas (spec-49): BD falsa de helpers/chatMessageStore.ts.
      find: chatFind,
      findOne: chatFindOne
    }
  }),
  // spec-05 E1 (rareza #23): findCreditByNumber lee con `.lean<CreditLean>()`.
  credit: () => ({
    Credit: {
      findOne: (filter: FakeFilter) => ({ lean: () => clienteMocks.creditFindOne(filter) }),
      aggregate: (pipeline: object[]) => clienteMocks.creditAggregate(pipeline),
      find: (filter: FakeFilter) => {
        clienteMocks.creditFind(filter);
        return {
          select: (fields: string) => {
            clienteMocks.creditSelect(fields);
            return { lean: clienteMocks.creditLean };
          },
          lean: () => clienteMocks.creditPhonesLean(filter)
        };
      },
      distinct: (field: string, filter: FakeFilter) => clienteMocks.creditDistinct(field, filter),
      updateOne: clienteMocks.creditUpdateOne
    }
  }),
  renovacionCita: renovacionCitaOverrides,
  clienteCredito: () => ({
    ClienteCredito: {
      findOne: (filter: FakeFilter) => ({ lean: () => clienteMocks.clienteCreditoFindOne(filter) }),
      exists: (filter: FakeFilter) => clienteMocks.clienteCreditoExists(filter),
      bulkWrite: clienteMocks.clienteCreditoBulkWrite,
      updateOne: clienteMocks.clienteCreditoUpdateOne
    }
  }),
  creditPhoneChange: () => ({ CreditPhoneChange: { create: clienteMocks.creditPhoneChangeCreate } }),
  paymentProof: paymentProofOverrides,
  sleep: () => ({ sleep: clienteMocks.sleep }),
  paths: () => tmpUploads,
  prospect: () => ({
    Prospect: {
      updateOne: clienteMocks.prospectUpdateOne,
      findOne: (filter: FakeFilter) => ({ lean: () => clienteMocks.prospectFindOne(filter) })
    }
  })
};

/** Módulo aislado: sus exports reales con los de frontera sustituidos. */
export function mockedModule(input: ClienteMockedModuleInput): Record<string, unknown> {
  return { ...input.original, ...MODULE_OVERRIDES[input.module]() };
}

/**
 * Deja la frontera en su estado base: BD vacía, cada envío devuelve el messageId que dio Meta (spec-34: los envíos
 * devuelven el id ya leído, no la respuesta cruda), sin teléfono de contacto.
 */
export function resetClienteMocks(): void {
  Object.values(clienteMocks).forEach((mock) => mock.mockReset());
  const m = clienteMocks;
  testEnv.CONTACTO_TEL = '';
  m.sendText.mockResolvedValue(OUT_IDS.text);
  m.sendButtons.mockResolvedValue(OUT_IDS.buttons);
  m.sendList.mockResolvedValue(OUT_IDS.list);
  m.sendTemplate.mockResolvedValue(OUT_IDS.template);
  m.sendTemplateEjemploComprobantePago.mockResolvedValue(OUT_IDS.template);
  m.uploadImageMedia.mockResolvedValue({ id: 'media-gancho-1' });
  m.conversationAggregate.mockResolvedValue([]);
  resetChatMessages();
  m.creditLean.mockResolvedValue([]);
  m.creditAggregate.mockResolvedValue([]);
  m.renovacionCitaLean.mockResolvedValue([]);
  m.renovacionCitaFindOneAndUpdate.mockResolvedValue(null);
  m.renovacionCitaFindById.mockResolvedValue(null);
  m.renovacionCitaFindOne.mockReset();
  m.renovacionCitaFindOne.mockResolvedValue(null);
  m.conversationFindOne.mockResolvedValue(null);
  m.conversationFindOneAndUpdate.mockResolvedValue({});
  m.conversationUpdateOne.mockResolvedValue({});
  m.messageCreate.mockImplementation((doc: SavedOutgoingMessage) => Promise.resolve(doc));
  m.creditFindOne.mockResolvedValue(null);
  m.clienteCreditoFindOne.mockResolvedValue(null);
  m.clienteCreditoExists.mockResolvedValue(null);
  m.prospectUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
  m.prospectFindOne.mockResolvedValue(null);
  m.clienteCreditoBulkWrite.mockResolvedValue({ upsertedCount: 0, modifiedCount: 0 });
  m.creditUpdateOne.mockClear();
  m.clienteCreditoUpdateOne.mockReset();
  m.clienteCreditoUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
  m.creditPhoneChangeCreate.mockClear();
  m.paymentProofCreate.mockImplementation((doc: FakeFilter) => Promise.resolve(doc));
  m.paymentProofFindOneAndUpdate.mockResolvedValue(null);
  m.creditPhonesLean.mockResolvedValue([]);
  m.creditDistinct.mockResolvedValue([]);
  m.paymentProofLean.mockResolvedValue([]);
  m.paymentProofCountDocuments.mockResolvedValue(0);
  m.paymentProofWriteById.mockResolvedValue(null);
  m.paymentProofExists.mockResolvedValue(null);
  m.paymentProofFindById.mockResolvedValue(null);
  m.paymentProofFindOne.mockResolvedValue(null);
  m.sleep.mockResolvedValue(undefined);
}

/** El crédito está registrado a uno de los teléfonos del filtro (`waId: { $in }`, spec-48); sin filtro de teléfono, sí. */
function creditMatchesPhone(input: CreditMatchesPhoneInput): boolean {
  const { credit, filter } = input;
  const phones = filter.waId;
  if (phones === undefined) return true;
  if (typeof phones !== 'object' || phones === null || !('$in' in phones) || !Array.isArray(phones.$in)) return false;
  return phones.$in.includes(credit.waId);
}

/** BD falsa: `Credit.findOne` (con el teléfono si lo pide, spec-48) y `ClienteCredito.findOne` responden según el filtro, como Mongo. */
export function withCatalog(input: FakeCatalogInput): void {
  const credits = input.credits ?? [];
  const clientes = input.clientes ?? [];
  clienteMocks.creditFindOne.mockImplementation((filter: FakeFilter) =>
    Promise.resolve(
      credits.find(
        (credit) => credit.numeroCredito === filter.numeroCredito && credit.activo === filter.activo && creditMatchesPhone({ credit, filter })
      ) ?? null
    )
  );
  clienteMocks.clienteCreditoFindOne.mockImplementation((filter: FakeFilter) =>
    Promise.resolve(clientes.find((cliente) => cliente.waId === filter.waId && cliente.activo === filter.activo) ?? null)
  );
}

/** Cada `$set` que llegó a la conversación (`updateConversationState`), en orden. */
export function statePatches(): Array<Record<string, unknown>> {
  return clienteMocks.conversationFindOneAndUpdate.mock.calls.map(([, update]) => update.$set);
}

/**
 * `Message.create` responde como Mongo (spec-08, DTO de mensajes): el mensaje guardado con ese `_id`, `createdAt` y
 * `updatedAt` en esa fecha y `__v` 0. Sin esto la BD falsa devuelve solo lo que se le pasó.
 */
export function persistMessagesAs(input: PersistedMessageInput): void {
  const objectId = new Types.ObjectId(input.id);
  clienteMocks.messageCreate.mockImplementation((doc: SavedOutgoingMessage) =>
    Promise.resolve({ ...doc, _id: objectId, createdAt: input.createdAt, updatedAt: input.createdAt, __v: 0 })
  );
}

/** Cada mensaje saliente guardado en el historial (`saveOutgoingMessage`), en orden. */
export function savedMessages(): SavedOutgoingMessage[] {
  return clienteMocks.messageCreate.mock.calls.map(([doc]) => doc);
}

/**
 * Los `$set` con que empezó una solicitud de atención personalizada (`startAttention`: `Conversation.updateOne` al stage
 * ATENCION), en orden. Las demás escrituras de la conversación no se cuentan.
 */
export function attentionStarts(): Array<Record<string, unknown>> {
  return clienteMocks.conversationUpdateOne.mock.calls
    .map(([, update]) => update.$set)
    .filter((set) => set?.stage === 'ATENCION');
}

/**
 * Las escrituras de la solicitud de atención en la conversación (`Conversation.updateOne` que no es el `lastMessageAt`
 * de cada mensaje guardado en el historial), en orden: [filtro, cambio].
 */
export function attentionWrites(): unknown[][] {
  return clienteMocks.conversationUpdateOne.mock.calls.filter(([, update]) => !('$set' in update && 'lastMessageAt' in update.$set));
}
