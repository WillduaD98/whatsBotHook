// Types de los tests de caracterización del módulo de clientes (spec-05 Fase 1b): menú de cliente, pagos y racha
// del piloto, plantillas del piloto y servicios de consulta. Solo types (CLAUDE.md §2).
import type { Types } from 'mongoose';
import type { handleClienteFlow } from '../../flows/cliente.flow.js';
import type { RenewalEntry, RenewalFlowInput } from '../../types/renovacion.types.js';
import type { OriginalModule } from './moduleMocks.types.js';

/** Módulos de frontera que se sustituyen: modelos (BD), envío de WhatsApp, config, uploads, disco del gancho y pausas. */
export type ClienteMockedModule =
  | 'env'
  | 'whatsapp'
  | 'conversation'
  | 'message'
  | 'credit'
  | 'clienteCredito'
  | 'paymentProof'
  | 'gancho'
  | 'sleep'
  | 'paths'
  | 'renovacionCita'
  | 'prospect'
  | 'creditPhoneChange';

/** Entrada de la fábrica de un módulo aislado: cuál es y sus exports reales (se conservan los que no se sustituyen). */
export type ClienteMockedModuleInput = {
  module: ClienteMockedModule;
  original: OriginalModule;
};

/** Filtro con el que se busca o actualiza un documento en los modelos falsos. */
export type FakeFilter = Record<string, unknown>;

/** Consulta encadenada falsa de `PaymentProof.find(...)` (sort → skip → limit → lean). */
export type FakePaymentProofQuery = {
  sort: (sort: FakeFilter) => FakePaymentProofQuery;
  skip: (count: number) => FakePaymentProofQuery;
  limit: (count: number) => FakePaymentProofQuery;
  lean: () => unknown;
};

/** Actualización que recibe `Conversation.findOneAndUpdate` desde `updateConversationState`. */
export type ConversationUpdate = {
  $set: Record<string, unknown>;
};

/** Crédito del catálogo falso (lo que devuelve `Credit.findOne`). */
export type FakeCredit = {
  numeroCredito: string;
  nombre: string;
  clabe: string;
  referencia: string;
  activo: boolean;
  // spec-18: el teléfono del CSV de Créditos (la Cartera manda el recordatorio a ese número).
  waId?: string | null;
};

/** Un intento fallido de verificación guardado (spec-48, `ClienteVerificationAttempt`). */
export type FakeVerificationAttempt = {
  waId: string;
  at: Date;
};

/** Filtro del conteo de intentos de `countRecentFailedVerifications`: las formas del teléfono y desde cuándo. */
export type FakeVerificationAttemptFilter = {
  waId: { $in: string[] };
  at: { $gt: Date };
};

/** Entrada de `creditMatchesPhone`: el crédito del catálogo y el filtro con que se busca. */
export type CreditMatchesPhoneInput = {
  credit: FakeCredit;
  filter: FakeFilter;
};

/** Perfil del piloto falso (lo que devuelve `ClienteCredito.findOne().lean()`). */
export type FakeClienteCredito = {
  waId: string;
  numeroCredito: string;
  racha: number;
  nivel: number;
  limite: number;
  /** Solo los casos del flujo de renovación los necesitan (plazos autorizados y tasa del cliente). */
  plazos?: number[];
  tasaSemanal?: number;
  activo: boolean;
};

/** Entrada de la BD falsa: los créditos y perfiles del piloto que existen en el caso. */
export type FakeCatalogInput = {
  credits?: FakeCredit[];
  clientes?: FakeClienteCredito[];
};

/** Mensaje saliente tal como llega a `Message.create` (lo que guarda `saveOutgoingMessage`). */
export type SavedOutgoingMessage = {
  waId: string;
  text: string;
  type: string;
  messageId: string;
  mediaUrl?: string;
  mimeType?: string;
  metadata?: unknown;
};

/** Lo que devuelve `Message.create` en Mongo: el mensaje guardado más su `_id`, sus fechas y la versión. */
export type PersistedOutgoingMessage = SavedOutgoingMessage & {
  _id?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
  __v?: number;
};

/** Entrada de `persistMessagesAs`: el `_id` (hex) y la fecha que Mongo le pone al mensaje que se guarda. */
export type PersistedMessageInput = {
  id: string;
  createdAt: Date;
};

/** Entrada del rechazo de Meta que arma el test: el código de Graph y su descripción. */
export type MetaRejectionInput = {
  code: number;
  message: string;
};

/** Cuerpo de error tal cual lo arma el test (puede tener forma rara: spec-12 ronda 5b, validación con Zod). */
export type MetaRejectionBodyInput = {
  /** Objeto de error de Graph (con o sin forma válida) o un cuerpo que no es objeto (p.ej. HTML de un proxy). */
  data: Record<string, unknown> | string;
};

/** Parámetros de `handleClienteFlow` que cambian por caso (el waId y el número que responde son fijos). */
export type ClienteFlowTestInput = Omit<Parameters<typeof handleClienteFlow>[0], 'waId' | 'senderPhoneNumberId'>;

/** Un mensaje del cliente desde un WhatsApp dado (spec-48: el 52 y el 521 del mismo número). */
export type ClienteFlowFromInput = ClienteFlowTestInput & { waId: string };

/** Intentos fallidos seguidos desde ese WhatsApp, por el camino real (un número que no existe). */
export type FailedAttemptsInput = { count: number; waId: string };

/**
 * Un mensaje del cliente a medio flujo de renovación: el paso en que va, lo que escribió o tocó y lo que el flujo
 * ya guardó en `slots.renovacion` (el waId, el número que responde y los demás slots son fijos).
 */
export type RenovacionTurnInput = Pick<RenewalFlowInput, 'stage'> &
  Partial<Pick<RenewalFlowInput, 'text' | 'interactiveBtnId'>> & {
    renovacion?: Record<string, unknown>;
  };

/** Cambio de paso esperado del flujo de renovación: el stage nuevo y lo que queda en `slots.renovacion`. */
export type RenovacionStepPatchInput = Pick<RenewalFlowInput, 'stage'> & {
  renovacion: Record<string, unknown>;
};

/** Cambio en el perfil del piloto para un caso del flujo de renovación (límite o plazos distintos a los de María). */
export type RenovacionProfileChange = Partial<Pick<FakeClienteCredito, 'limite' | 'plazos'>>;

/** Caso de NO RENOVACIÓN: el perfil que no autoriza renovar y por dónde entró el cliente. */
export type NoRenewalCase = {
  label: string;
  profile: RenovacionProfileChange;
  entry: RenewalEntry;
};

/** Caso del guardrail: el paso, el botón que tocó y el cambio del perfil desde que escribió monto y plazo. */
export type RenewalGuardrailCase = Pick<RenewalFlowInput, 'stage'> & {
  label: string;
  interactiveBtnId: string;
  profile: RenovacionProfileChange;
};

/** Entrada de `expectAttentionStarted`: con qué estado y qué nombre empezó la solicitud de atención personalizada. */
export type AttentionStartedInput = {
  status: 'ASKING_NAME' | 'ASKING_REASON';
  name: string | null;
};

/** Entrada de `discardProof` (spec-40): el comprobante, el body (vacío por omisión) y si va sin token. */
export type DiscardProofInput = {
  id: string;
  body?: Record<string, unknown>;
  withoutToken?: boolean;
};

/** Mensaje guardado en la BD falsa del chat (spec-49): su id, su chat, su fecha y los demás campos del documento. */
export type FakeChatMessage = {
  _id: Types.ObjectId;
  waId: string;
  createdAt: Date;
} & Record<string, unknown>;

/** Una rama del `$or` del cursor: fecha menor, o la misma fecha con id menor. */
export type FakeChatOlderClause = {
  createdAt: Date | { $lt: Date };
  _id?: { $lt: Types.ObjectId };
};

/** Filtro con que panelMessages.service lee el chat: el teléfono, el id del cursor o los anteriores a él. */
export type FakeChatFilter = {
  waId: string;
  _id?: string | Types.ObjectId;
  $or?: FakeChatOlderClause[];
};

/** Orden de `.sort()`: campo → 1 (ascendente) o -1 (descendente). */
export type FakeChatSort = Record<string, 1 | -1>;

/** Entrada de `matchesChatFilter` (BD falsa del chat): el documento y el filtro. */
export type ChatFilterMatchInput = {
  doc: FakeChatMessage;
  filter: FakeChatFilter;
};

/** Entrada de `matchesOlderClause` (BD falsa del chat): el documento y una rama del cursor. */
export type OlderClauseMatchInput = {
  doc: FakeChatMessage;
  clause: FakeChatOlderClause;
};

/** Entrada de `compareBySort` (BD falsa del chat): los dos documentos y el orden pedido. */
export type ChatSortCompareInput = {
  left: FakeChatMessage;
  right: FakeChatMessage;
  sort: FakeChatSort;
};

/** Entrada de `givenChatMessages`: los mensajes que se guardan en el chat falso. */
export type GivenChatMessagesInput = {
  messages: readonly FakeChatMessage[];
};

/** Entrada de `failNextChatRead`: el error con que falla la siguiente lectura del chat. */
export type FailChatReadInput = {
  error: Error;
};
