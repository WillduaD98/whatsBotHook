// Types de los tests de caracterización de processIncomingMessage (spec-02 Fase 1b). Solo types (CLAUDE.md §2).
import type { IncomingContent } from '../../types/incomingMessage.types.js';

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
};

/** Resultado de un flujo `handle*` (asesor, cliente, renovación, faq, prospectos, pre-solicitud). */
export type FlowResult = { handled: boolean; goToMainMenu?: boolean; goToFaqMenu?: boolean };

/** Grupos de módulos aislados; cada uno sustituye solo sus exports con efectos (los puros quedan reales). */
export type MockedModuleGroup =
  | 'whatsapp'
  | 'media'
  | 'context'
  | 'pilotoPago'
  | 'pilotoRacha'
  | 'renovacion'
  | 'asesor'
  | 'cliente'
  | 'faq'
  | 'prospect'
  | 'clienteCredito'
  | 'campaignTouch'
  | 'campaignKeyword';

/** Entrada de `withMocks`: el grupo aislado y el módulo original, cuyos exports puros se conservan. */
export type WithMocksInput = {
  group: MockedModuleGroup;
  original: Record<string, unknown>;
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
