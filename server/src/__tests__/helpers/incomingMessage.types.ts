// Types de los tests de caracterización de processIncomingMessage (spec-02 Fase 1b). Solo types (CLAUDE.md §2).

/** Botón como lo arma el bot (id + título) en `sendButtons`. */
export type TestButton = { id: string; title: string };

/**
 * Mensaje crudo de WhatsApp tal como lo deja el worker en `msg` (forma de Meta). Laxo a propósito:
 * `processIncomingMessage` recibe `msg: any` (excepción legado aprobada) y los fixtures arman cada tipo.
 */
export type InboundMessage = { type?: string } & Record<string, unknown>;

/** Lo que devuelve `upsertConversation` en cada caso: solo los campos que lee la escalera. */
export type ConversationFixture = {
  stage?: string;
  lastIntent?: string;
  slots?: Record<string, unknown>;
  subscriptionOfferPending?: boolean;
};

/** Resultado de un flujo `handle*` (asesor, cliente, renovación, faq, engage, pre-solicitud). */
export type FlowResult = { handled: boolean; goToMainMenu?: boolean; goToFaqMenu?: boolean };

/** Grupos de módulos aislados; cada uno sustituye solo sus exports con efectos (los puros quedan reales). */
export type MockedModuleGroup =
  | 'whatsapp'
  | 'media'
  | 'context'
  | 'location'
  | 'weeklyTip'
  | 'pilotoPago'
  | 'pilotoRacha'
  | 'renovacion'
  | 'asesor'
  | 'cliente'
  | 'faq'
  | 'engage'
  | 'preSolicitud';

/** Los colaboradores falsos (`vi.fn`) que usan las fábricas de `vi.mock` de un archivo de test. */
export type IncomingMocks = (typeof import('./incomingMessageMocks.js'))['incomingMocks'];

/** Pieza bajo prueba ya cargada + sus colaboradores falsos de esa misma carga. */
export type IncomingSubject = {
  run: (msg: InboundMessage) => Promise<void>;
  m: IncomingMocks;
};
