// Types del procesamiento de un mensaje entrante de WhatsApp (spec-02 Fase 2): el mensaje ya entendido,
// la foto del contexto que recibe cada grupo de la escalera y lo que cada grupo devuelve. Solo types (§2).
import type { InferSchemaType } from "mongoose";
import type { Conversation } from "../models/Conversation.js";
import type { AttentionStatus } from "../shared/attention.types.js";
import type { ConversationIntent, ConversationStage } from "../shared/conversation.types.js";
import type { ConversationSlots } from "../shared/slots.types.js";
import type { BusinessPhoneNumberId, WaId, WhatsAppMediaId, WhatsAppMessageId } from "../shared/whatsapp.types.js";
import type { Intent } from "./intent.types.js";
import type { CampaignKeyword } from "./campaign.types.js";

/**
 * Id de un botón o una opción de lista del bot (`NAV_MENU`, `MENU_FAQ`, `PRS_PRIVACY_ACCEPT`…): lo pone el bot al mandar el
 * mensaje interactivo y Meta lo devuelve cuando el cliente lo toca. Texto libre de hasta 256 caracteres (Meta).
 */
export type ButtonId = string;

/** Botón de una plantilla de Meta (type "button"): Meta manda el texto del botón como payload. */
export type InboundTemplateButton = {
  payload: string | undefined;
  text: string | undefined;
};

/** Respuesta a un botón o lista del bot (type "interactive": `button_reply` o `list_reply`). */
export type InboundInteractiveReply = {
  id: ButtonId | undefined;
  title: string | undefined;
};

/** Foto o documento adjunto, tal como lo describe Meta (el archivo se baja aparte). */
export type InboundMediaAttachment = {
  id: WhatsAppMediaId | undefined;
  mimeType: string | undefined;
  caption: string | undefined;
  /** Nombre original (solo documentos). */
  filename: string | undefined;
};

/** Ubicación compartida por el cliente (coordenadas ya convertidas a número). */
export type InboundLocation = {
  latitude: number;
  longitude: number;
};

/**
 * Mensaje de WhatsApp leído con tolerancia desde el `unknown` del payload: un campo que falta o no tiene la forma
 * esperada queda `undefined` (igual que el `msg?.x` de antes); nunca se rechaza el mensaje.
 */
export type InboundWhatsAppMessage = {
  type: string | undefined;
  textBody: string | undefined;
  button: InboundTemplateButton | undefined;
  interactiveReply: InboundInteractiveReply | undefined;
  image: InboundMediaAttachment | undefined;
  document: InboundMediaAttachment | undefined;
  location: InboundLocation | undefined;
};

/** Lo que dice el mensaje (P1–P3 y el texto/caption de P4–P5): con esto decide la escalera. */
export type IncomingContent = {
  /** `type` de Meta, o `"text"` si no vino. */
  type: string;
  text: string;
  interactiveBtnId: ButtonId | undefined;
  interactiveBtnTitle: string | undefined;
  mimeType: string | undefined;
  caption: string | undefined;
};

/** Adjunto que hay que bajar de Meta (P4–P5): su id y la extensión con que se guarda. */
export type IncomingMediaDownload = {
  kind: "image" | "document";
  mediaId: WhatsAppMediaId;
  extension: string;
};

/** Datos con que se guarda el mensaje entrante (los opcionales solo van si existen). */
export type IncomingMessageRecord = {
  waId: WaId;
  text: string;
  type: IncomingContent["type"];
  messageId?: WhatsAppMessageId;
  mediaUrl?: string;
  mimeType?: string;
  caption?: string;
};

/** Entrada de `buildIncomingMessageRecord`: el mensaje ya entendido más su id de Meta y la URL del adjunto guardado. */
export type IncomingMessageRecordInput = {
  waId: WaId;
  messageId: WhatsAppMessageId | undefined;
  content: IncomingContent;
  mediaUrl: string | undefined;
};

/** Lo que se lee de la conversación guardada (derivado del modelo). */
export type ConversationStateLean = Pick<
  InferSchemaType<typeof Conversation.schema>,
  "stage" | "lastIntent" | "slots" | "attention"
>;

/** Foto de la conversación al recibir el mensaje (con los defaults de siempre). */
export type ConversationSnapshot = {
  /** `CONVERSATION_START_STAGE` si la conversación no tiene etapa. */
  stage: ConversationStage;
  lastIntent: ConversationIntent;
  slots: ConversationSlots | undefined;
  /** Estado de la solicitud de atención personalizada (spec-14 A4a); `null` si no tiene una. */
  attentionStatus: AttentionStatus | null;
};

/** Texto, id y título del botón tocado (P1–P3). */
export type IncomingTextAndButton = Pick<IncomingContent, "text" | "interactiveBtnId" | "interactiveBtnTitle">;

/** Texto ya ajustado por el adjunto y los datos del adjunto (P4–P5). */
export type IncomingAttachmentText = Pick<IncomingContent, "text" | "mimeType" | "caption">;

/** Entrada de `readTemplateButtonContent`: el botón de plantilla, si vino. */
export type TemplateButtonContentInput = {
  button: InboundTemplateButton | undefined;
};

/** Entrada de `readInteractiveContent`: la respuesta a un botón o lista del bot, si vino. */
export type InteractiveContentInput = {
  reply: InboundInteractiveReply | undefined;
};

/** Entrada de las lecturas que dependen del tipo del mensaje: el mensaje y su `type` ya resuelto (default `"text"`). */
export type InboundMessageWithTypeInput = {
  message: InboundWhatsAppMessage;
  type: IncomingContent["type"];
};

/** Entrada de `applyAttachmentText`: el mensaje con su tipo y el texto leído hasta ahora. */
export type AttachmentTextInput = InboundMessageWithTypeInput & {
  text: string;
};

/** Entrada de `imageExtension`: el MIME de la foto, si vino. */
export type ImageExtensionInput = Pick<InboundMediaAttachment, "mimeType">;

/** Entrada de `documentExtension`: el nombre original y el MIME del documento, si vinieron. */
export type DocumentExtensionInput = Pick<InboundMediaAttachment, "filename" | "mimeType">;

/** Entrada de `buildMediaFilename`: de quién es, el id de Meta, la extensión y el momento de la descarga (epoch ms). */
export type MediaFilenameInput = {
  waId: WaId;
  mediaId: WhatsAppMediaId;
  extension: string;
  timestamp: number;
};

/** Entrada de `downloadIncomingMedia`: de quién es el mensaje y el adjunto por bajar (`null` = no hay). */
export type DownloadIncomingMediaInput = {
  waId: WaId;
  download: IncomingMediaDownload | null;
};

/** Entrada de `toConversationSnapshot`: la conversación guardada, si existe. */
export type ConversationSnapshotInput = {
  conversation: ConversationStateLean | null | undefined;
};

/** Entrada de `isInBotFlow`: la etapa de la conversación. */
export type ConversationStageInput = Pick<ConversationSnapshot, "stage">;

/**
 * Las formas normalizadas de un texto con que la escalera lo compara (P8). Las arma `toTextForms`, la misma para un
 * mensaje entrante y para revisar una frase de campaña nueva (spec-13).
 */
export type IncomingTextForms = {
  /** Minúsculas y sin acentos. */
  menuCandidate: string;
  /** `menuCandidate` solo con `[a-z0-9]`. */
  menuCandidateCompact: string;
  /** Compacto con `z→s`, `v→b` y letras repetidas a una. */
  exitCandidate: string;
};

/** Señales que se sacan del texto (P8) para los atajos y el menú: sus formas normalizadas y lo que se lee de ellas. */
export type IncomingTextSignals = IncomingTextForms & {
  /**
   * Llave de la campaña (compactada en MAYÚSCULAS, tal como está en el catálogo) si el mensaje completo es
   * exactamente una de sus palabras o frases; `null` si no. Decide la entrada al flujo de prospectos (E27, spec-11)
   * y el registro de origen del prospecto.
   */
  campaignKeyword: CampaignKeyword | null;
};

/** Entrada de `saveIncomingSafely`: el registro del mensaje entrante y su `messageId` (lo único que va al log). */
export type SaveIncomingSafelyInput = {
  record: IncomingMessageRecord;
  messageId: WhatsAppMessageId | undefined;
};

/**
 * Entrada de `readTextSignals`: el mensaje ya entendido del que se sacan las señales de texto y el catálogo de
 * palabras de campaña activas (de BD, spec-06) contra el que se compara.
 */
export type ReadTextSignalsInput = {
  content: IncomingContent;
  campaignCatalog: readonly CampaignKeyword[];
};

/** Botón de un mensaje interactivo del bot. */
export type MenuButton = {
  id: ButtonId;
  title: string;
};

/** Todo lo que un grupo de la escalera necesita saber del mensaje. Inmutable: ningún grupo lo modifica. */
export type IncomingMessageContext = Readonly<{
  waId: WaId;
  phoneNumberId: BusinessPhoneNumberId | undefined;
  message: InboundWhatsAppMessage;
  content: IncomingContent;
  mediaUrl: string | undefined;
  conversation: ConversationSnapshot;
  signals: IncomingTextSignals;
}>;

/**
 * Desenlace de un grupo de la escalera (§9a): lo atendió (la escalera termina) o no le toca (sigue el siguiente).
 * `HANDLED_UNKNOWN` es atendido con "no te entendí" (spec-14 A4a): termina igual, pero no reinicia el contador de "no
 * entendí" seguidos (cualquier `HANDLED` sí lo reinicia).
 */
export type StepOutcome = { kind: "HANDLED" } | { kind: "HANDLED_UNKNOWN" } | { kind: "NEXT" };

/** Una regla dentro de un grupo: si aplica, actúa y devuelve `HANDLED`; si no, `NEXT`. */
export type IncomingRule = (context: IncomingMessageContext) => Promise<StepOutcome>;

/** Un grupo de la escalera: el mismo contrato que una regla (recibe el contexto y dice si atendió). */
export type IncomingStep = IncomingRule;

/** Entrada de `answerIntent` y `replyWithIntent` (E31–E35): el contexto del mensaje y la intención ya decidida. */
export type IntentReplyInput = {
  context: IncomingMessageContext;
  intent: Intent;
};

/** Resultado común de los flujos (`handle*Flow`): si atendió y si hay que mandar el menú principal. */
export type FlowStepResult = {
  handled: boolean;
  goToMainMenu?: boolean;
};

/** Entrada de `handledIf`: si la regla actuó. */
export type HandledIfInput = {
  acted: boolean;
};

/** Entrada de `runRules`: el contexto del mensaje y las reglas del grupo, en orden. */
export type RunRulesInput = {
  context: IncomingMessageContext;
  rules: readonly IncomingRule[];
};

/** Entrada de `resolveFlowResult`: el contexto del mensaje y lo que devolvió el flujo. */
export type ResolveFlowResultInput = {
  context: IncomingMessageContext;
  result: FlowStepResult;
};

/** Entrada de `toInteractiveHistoryText`: el cuerpo del mensaje y sus botones u opciones de lista. */
export type InteractiveTextInput = {
  body: string;
  buttons: readonly MenuButton[];
};

/** Entrada de `sendMainMenu`: a quién y desde qué número del negocio. */
export type MainMenuInput = {
  waId: WaId;
  phoneNumberId: BusinessPhoneNumberId | undefined;
};

/** Entrada de `processIncomingMessage` (la arma el worker desde el `WebhookEvent`). */
export type ProcessIncomingMessageInput = {
  waId: WaId;
  messageId?: WhatsAppMessageId | undefined;
  /** Mensaje crudo de Meta; se parsea con tolerancia en el mapper. */
  msg: unknown;
  inboundPhoneNumberId?: BusinessPhoneNumberId | undefined;
};
