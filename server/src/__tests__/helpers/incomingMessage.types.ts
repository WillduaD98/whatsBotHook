// Types de los tests de caracterización de processIncomingMessage (spec-02 Fase 1b). Solo types (CLAUDE.md §2).
import type { IncomingContent } from '../../types/whatsapp.types.js';
import type { incomingMocks } from './incomingMessageMocks.js';
import type { OriginalModule } from './moduleMocks.types.js';

/** Botón como lo arma el bot (id + título) en `sendButtons`. */
export type TestButton = { id: string; title: string };

/**
 * Mensaje crudo de WhatsApp tal como lo deja el worker en `msg` (forma de Meta). Laxo a propósito:
 * `processIncomingMessage` recibe `msg: any` (excepción legado aprobada) y los fixtures arman cada tipo.
 */
export type InboundMessage = { type?: string } & Record<string, unknown>;

/** Lo que devuelve `upsertConversation` en cada caso: solo los campos que lee la escalera (spec-08: ya no la oferta de suscripción). */
export type ConversationFixture = {
  stage?: string;
  lastIntent?: string;
  slots?: Record<string, unknown>;
  /** spec-14: la conversación ya verificó su crédito en el chat (es cliente y no entra al embudo). */
  clienteVerificado?: boolean;
  /** spec-14 A4a: la solicitud de atención personalizada en curso (solo su estado), o `null` si no hay. */
  attention?: AttentionFixture | null;
};

/** Solicitud de atención personalizada guardada en la conversación (spec-14 A4a): solo su estado. */
export type AttentionFixture = {
  status: 'ASKING_NAME' | 'ASKING_REASON' | 'WRITING' | 'QUEUED';
};

/** Resultado de un flujo `handle*` (asesor, cliente, renovación, faq, prospectos, pre-solicitud). */
export type FlowResult = { handled: boolean; goToMainMenu?: boolean; goToFaqMenu?: boolean };

/** Grupos de módulos aislados; cada uno sustituye solo sus exports con efectos (los puros quedan reales). */
export type MockedModuleGroup =
  | 'whatsapp'
  | 'media'
  | 'mediaQuota'
  | 'context'
  | 'pilotoPago'
  | 'pilotoRacha'
  | 'renovacion'
  | 'attention'
  | 'attentionService'
  | 'asesorQueue'
  | 'cliente'
  | 'faq'
  | 'prospect'
  | 'clienteCredito'
  | 'campaignTouch'
  | 'campaignKeyword'
  | 'aiRouter';

/** Entrada de `withMocks`: el grupo aislado y el módulo original, cuyos exports puros se conservan. */
export type WithMocksInput = {
  group: MockedModuleGroup;
  original: OriginalModule;
};

/** Los colaboradores falsos (`vi.fn`) que usan las fábricas de `vi.mock` de un archivo de test. */
export type IncomingMocks = (typeof import('./incomingMessageMocks.js'))['incomingMocks'];

/**
 * Entrada del helper `contentOf` de los tests de señales de texto: el texto del mensaje y, para botones,
 * los campos de `IncomingContent` que cambian respecto a un mensaje de texto simple.
 */
export type TestContentInput = {
  text: string;
  overrides?: Partial<IncomingContent>;
};

/** Pieza bajo prueba ya cargada + sus colaboradores falsos de esa misma carga. */
export type IncomingSubject = {
  run: (msg: InboundMessage) => Promise<void>;
  m: IncomingMocks;
};

/** Entrada de `callsAfter` (spec-14, línea base del referral): el mensaje entrante que se procesa. */
export type CallsAfterInput = {
  msg: InboundMessage;
};

/** Llamadas que recibió cada pieza de la frontera falsa de la escalera, por nombre (para comparar dos corridas). */
export type MockCallsByName = [string, unknown[][]][];

/** Entrada de `withConversation` (spec-14): cómo está la conversación antes del mensaje. */
export type WithConversationInput = {
  conversation: ConversationFixture;
};

/** Entrada de `sentToClient` (spec-14): el service cargado cuyas respuestas se leen. */
export type SentToClientInput = {
  subject: IncomingSubject;
};

/** Lo que el bot le mandó al cliente: las llamadas a `sendText` y a `sendButtons`, en ese orden. */
export type SentToClientCalls = unknown[][][];

/** Nombre de un colaborador falso de la escalera (una llave de `incomingMocks`). */
export type IncomingMockName = keyof typeof incomingMocks;

/** spec-43: el motivo con que quedó cerrado el prospecto del caso. */
export type ClosedProspectGivenInput = {
  outcome: string;
};

/** Entrada de `runTexts` (incomingMessage.inboundLimit.test.ts): cuántos textos "Hola" seguidos del mismo número. */
export type RunTextsInput = {
  count: number;
};

/** Prospecto en la BD falsa del reloj de recordatorios (incomingMessage.reminderClock.test.ts, spec-53). */
export type FakeInboundProspect = {
  waId: string;
  step: string;
  lastInboundAt: Date | null;
  lastInboundPhoneNumberId: string | null;
  firstReminderFor: Date | null;
  lastReminderFor: Date | null;
};

/** Filtro monótono con que se mueve el reloj: sin reloj, o con uno anterior a la hora del mensaje. */
export type FakeInboundClockFilter = {
  waId: string;
  $or: Array<{ lastInboundAt: null } | { lastInboundAt: { $lt: Date } }>;
};

/** Escritura del reloj: la hora del mensaje y el número del negocio al que escribió. */
export type FakeInboundClockUpdate = {
  $set: { lastInboundAt: Date; lastInboundPhoneNumberId: string | null };
};

/** Entrada de `messageAt` (incomingMessage.reminderClock.test.ts): el texto y su `timestamp` de Meta (segundos). */
export type TimedMessageInput = {
  text: string;
  timestamp: string;
};
