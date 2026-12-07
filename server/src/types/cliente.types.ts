// Types del flujo de cliente (menú de cliente, verificación por número de crédito y comprobantes) y de lo que
// comparte con los flujos del piloto. Solo types (§2); los valores viven en shared/cliente.constants.ts. "Cliente" se
// queda como palabra del dominio (WD, spec-12); lo demás de cada nombre va en inglés.
import type { CLIENTE_PURPOSES, CLIENTE_STAGES } from "../shared/cliente.constants.js";
import type { ConversationStage } from "../shared/conversation.types.js";
import type { CreditNumber } from "../shared/credit.types.js";
import type { ConversationSlots } from "../shared/slots.types.js";
import type { BusinessPhoneNumberId, SendOptions, WaId } from "../shared/whatsapp.types.js";
import type { CreditLean } from "./credit.types.js";
import type { ButtonId, FlowStepResult, IncomingContent, IncomingMessageContext } from "./incomingMessage.types.js";

/** Uno de los stages del flujo de cliente (`CLIENTE:*`). */
export type ClienteStage = (typeof CLIENTE_STAGES)[keyof typeof CLIENTE_STAGES];

/** Para qué se verifica el número de crédito: "Datos para pagar" o "Ya pagué" (un valor de `CLIENTE_PURPOSES`). */
export type ClientePurpose = (typeof CLIENTE_PURPOSES)[keyof typeof CLIENTE_PURPOSES];

/** Lo que el flujo recuerda entre mensajes en `slots.cliente` (las llaves son las que ya están guardadas en BD). */
export type ClienteSlots = {
  /** Intentos fallidos (número no encontrado o nombre rechazado). */
  attempts?: number;
  numeroCredito?: CreditNumber;
  nombre?: string;
  purpose?: ClientePurpose;
  /**
   * El cliente tocó "Reenviar comprobante": el próximo comprobante reemplaza al que sigue en revisión. Se limpia al
   * recibirlo (spec-05, #11).
   */
  replacesPending?: true;
};

/** Datos de pago de un crédito que se le mandan al cliente. */
export type ClientePaymentData = Pick<CreditLean, "clabe" | "referencia">;

/** A quién se le responde y con qué número de WhatsApp del negocio (entrada de los envíos al cliente). */
export type ClienteReplyInput = {
  waId: WaId;
  opts: SendOptions;
};

/** Entrada de las operaciones sobre la conversación de un cliente: su WhatsApp. */
export type ClienteConversationInput = Pick<ClienteReplyInput, "waId">;

/** Entrada de `sendPaymentData`: a quién, sus datos de pago y con qué número del negocio. */
export type ClientePaymentDataInput = ClienteReplyInput & {
  credit: ClientePaymentData;
};

/** Entrada de `enterReceiptWithCredit`: el cliente ya ligado a su crédito y sus slots actuales. */
export type ClienteReceiptEntryInput = ClienteReplyInput & {
  baseSlots: ConversationSlots | undefined;
  creditNumber: CreditNumber;
};

/** Entrada del armado de `slots.cliente` sin número ni nombre: los intentos y el propósito actual. */
export type ClienteAttemptsSlotsInput = {
  attempts?: ClienteSlots["attempts"] | undefined;
  purpose?: ClienteSlots["purpose"] | undefined;
};

/** Lo que la escalera le pasa al flujo en cada mensaje mientras el stage es `CLIENTE:*`. */
export type ClienteFlowInput = {
  waId: WaId;
  stage: ConversationStage;
  type: IncomingContent["type"];
  text: IncomingContent["text"];
  interactiveBtnId?: ButtonId | undefined;
  slots: ConversationSlots | undefined;
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
  mediaUrl?: IncomingMessageContext["mediaUrl"];
  mimeType?: IncomingContent["mimeType"];
};

/** Lo que cada paso del flujo necesita del mensaje actual y de la conversación. */
export type ClienteContext = ClienteReplyInput &
  Pick<ClienteFlowInput, "type" | "text"> & {
    interactiveBtnId: ClienteFlowInput["interactiveBtnId"];
    mediaUrl: ClienteFlowInput["mediaUrl"];
    mimeType: ClienteFlowInput["mimeType"];
    /** Todos los slots de la conversación, para no pisar los que no son del flujo de cliente. */
    baseSlots: ConversationSlots;
    cliente: ClienteSlots;
  };

/** Un paso del flujo de cliente: atiende el mensaje con el contexto ya armado. */
export type ClienteStepHandler = (context: ClienteContext) => Promise<FlowStepResult>;

/** Entrada de la búsqueda del paso: el stage tal como está guardado en la conversación (texto libre). */
export type ClienteStageLookupInput = Pick<ClienteFlowInput, "stage">;

/** Entrada de la entrada a la verificación: el contexto y para qué se verifica. */
export type ClientePurposeEntryInput = {
  context: ClienteContext;
  purpose: ClientePurpose;
};

/** Por qué falló un intento de verificación. */
type ClienteAttemptFailure = "NOT_FOUND" | "MISMATCH";

/** Entrada del registro de un intento fallido: el contexto y por qué falló. */
export type ClienteFailedAttemptInput = {
  context: ClienteContext;
  reason: ClienteAttemptFailure;
};

/** Entrada de los avisos de intento fallido: cuántos lleva y el teléfono de contacto (vacío = sin teléfono). */
export type ClienteAttemptMessageInput = {
  attempts: number;
  contactTel: string;
};

/** Entrada del aviso de tope de intentos: el teléfono de contacto (vacío = sin teléfono). */
export type ClienteContactInput = Pick<ClienteAttemptMessageInput, "contactTel">;

/** Entrada de la pregunta "¿Tu nombre es …?": a quién y el nombre completo del crédito (se muestra abreviado). */
export type ClienteNameQuestionInput = ClienteReplyInput & {
  fullName: string;
};

/** Respuesta a "¿Tu nombre es …?". */
export type ClienteNameAnswer = "SI" | "NO";

/** Entrada de la lectura de la respuesta al nombre: el botón tocado o lo escrito. */
export type ClienteNameAnswerInput = Pick<ClienteContext, "type" | "text" | "interactiveBtnId">;

/** Entrada de la lectura de `slots.cliente`: los slots de la conversación tal como vienen de BD. */
export type ClienteSlotsReadInput = {
  slots: ConversationSlots;
};

/** Entrada del armado de slots: los slots de la conversación y el `slots.cliente` nuevo. */
export type ClienteSlotsMergeInput = {
  baseSlots: ConversationSlots;
  cliente: ClienteSlots;
};
