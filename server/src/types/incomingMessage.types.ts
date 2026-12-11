// Types del procesamiento de un mensaje entrante de WhatsApp (spec-02 Fase 2): el mensaje ya entendido,
// la foto del contexto que recibe cada grupo de la escalera y lo que cada grupo devuelve. Solo types (§2).
import type { InferSchemaType } from "mongoose";
import type { Conversation } from "../models/Conversation.js";
import type { AttentionStatus } from "./attention.types.js";
import type { ConversationIntent, ConversationStage } from "./conversation.types.js";
import type { GeoPoint } from "./coverage.types.js";
import type { FlowStepResult } from "./flow.types.js";
import type { InboundMediaRejection } from "./panelMessage.types.js";
import type { ConversationSlots } from "./slots.types.js";
import type {
  BusinessPhoneNumberId,
  ButtonId,
  IncomingContent,
  MenuButton,
  WaId,
  WhatsAppMediaId,
  WhatsAppMessageId
} from "./whatsapp.types.js";
import type { Intent } from "./intent.types.js";
import type { CampaignKeyword } from "./campaign.types.js";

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

/** Adjunto que hay que bajar de Meta (P4–P5): su id y la extensión con que se guarda. */
export type IncomingMediaDownload = {
  kind: "image" | "document";
  mediaId: WhatsAppMediaId;
  extension: string;
};

/**
 * Datos con que se guarda el mensaje entrante (los opcionales solo van si existen). Es también la entrada de
 * `saveIncomingMessage` (spec-28). `location`: las coordenadas de una ubicación que mandó el cliente.
 */
export type IncomingMessageRecord = {
  waId: WaId;
  text: string;
  type: IncomingContent["type"];
  messageId?: WhatsAppMessageId;
  mediaUrl?: string;
  mediaBytes?: number;
  mediaRejected?: InboundMediaRejection;
  mimeType?: string;
  caption?: string;
  location?: GeoPoint;
};

/**
 * Entrada de `buildIncomingMessageRecord`: el mensaje ya entendido más su id de Meta, la URL del adjunto guardado,
 * su peso o por qué no se guardó (spec-48) y, si fue una ubicación, su punto (spec-28).
 */
export type IncomingMessageRecordInput = {
  waId: WaId;
  messageId: WhatsAppMessageId | undefined;
  content: IncomingContent;
  mediaUrl: string | undefined;
  mediaBytes?: number | undefined;
  mediaRejected?: InboundMediaRejection | undefined;
  location: GeoPoint | undefined;
};

/**
 * Cómo quedó el archivo de un mensaje entrante (spec-48): guardado (su llave y su peso), no guardado por el tope
 * diario del número (`mediaRejected`), o sin archivo (no había, Meta no dio URL o la descarga falló: todo `undefined`).
 */
export type IncomingMediaResult = {
  mediaUrl: string | undefined;
  mediaBytes: number | undefined;
  mediaRejected: InboundMediaRejection | undefined;
};

/** Entrada de `fetchIncomingMedia`: de quién es, el adjunto por bajar y los bytes que caben en su tope diario. */
export type IncomingMediaFetchInput = {
  waId: WaId;
  download: IncomingMediaDownload;
  maxBytes: number;
};

/** Entrada de la suma del tope diario de archivos y del reclamo de su aviso: el número y el momento actual. */
export type InboundMediaQuotaInput = {
  waId: WaId;
  now: Date;
};

/** Fila de la suma de bytes guardados de un número en las últimas 24 h (spec-48). */
export type InboundMediaBytesRow = {
  total: number;
};

/** Cómo salió un aviso automático del bot: mandado (con el id de Meta, si lo dio) o no (Meta falló). */
export type BotNoticeSend = { sent: true; messageId: WhatsAppMessageId | undefined } | { sent: false };

/**
 * Entrada de `sendBotNoticeSafely`: a quién, el texto aprobado y qué escribir en el log si Meta falla (sin datos del
 * cliente).
 */
export type BotNoticeInput = InboundNoticeTarget & {
  text: string;
  failureLog: string;
};

/**
 * A quién va un aviso automático del bot y desde qué número del negocio: el mismo al que escribió el cliente (como el
 * resto de las respuestas del bot), así sale por su chat y dentro de su ventana de 24 h. `undefined` = número por
 * defecto (el webhook no trajo uno).
 */
export type InboundNoticeTarget = {
  waId: WaId;
  senderPhoneNumberId: BusinessPhoneNumberId | undefined;
};

/** Entrada de `handleInboundLimitReached` (spec-49): a quién avisar y si es el primer rechazo de la ventana. */
export type InboundLimitReachedInput = InboundNoticeTarget & {
  firstDenied: boolean;
};

/** Lo que se lee de la conversación guardada (derivado del modelo). */
export type ConversationStateLean = Pick<
  InferSchemaType<typeof Conversation.schema>,
  "stage" | "lastIntent" | "slots" | "attention" | "clienteVerificado"
>;

/** Foto de la conversación al recibir el mensaje (con los defaults de siempre). */
export type ConversationSnapshot = {
  /** `CONVERSATION_START_STAGE` si la conversación no tiene etapa. */
  stage: ConversationStage;
  lastIntent: ConversationIntent;
  slots: ConversationSlots | undefined;
  /** Estado de la solicitud de atención personalizada (spec-14 A4a); `null` si no tiene una. */
  attentionStatus: AttentionStatus | null;
  /** Ya se verificó como cliente con crédito (spec-43: la regla de prospectos cerrados no lo toca). */
  clienteVerificado: boolean;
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

/**
 * Entrada de `downloadIncomingMedia`: de quién es el mensaje, a qué número del negocio escribió (para el aviso del
 * tope) y el adjunto por bajar (`null` = no hay).
 */
export type DownloadIncomingMediaInput = InboundNoticeTarget & {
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

/**
 * Entrada de `handledAsProspectLocation`: el mensaje ya entendido, su punto (si fue una ubicación con coordenadas) y el
 * número del negocio que lo recibió, para responder desde el mismo (spec-28).
 */
export type ProspectLocationAttemptInput = {
  waId: WaId;
  message: InboundWhatsAppMessage;
  location: GeoPoint | undefined;
  inboundPhoneNumberId: BusinessPhoneNumberId | undefined;
};

/**
 * Entrada de `readInboundSentAt`: el mensaje crudo de Meta y la hora que se usa si no trae un `timestamp` válido (la
 * de proceso).
 */
export type InboundSentAtInput = {
  value: unknown;
  fallback: Date;
};

/** Entrada de `processIncomingMessage` (la arma el worker desde el `WebhookEvent`). */
export type ProcessIncomingMessageInput = {
  waId: WaId;
  messageId?: WhatsAppMessageId | undefined;
  /** Mensaje crudo de Meta; se parsea con tolerancia en el mapper. */
  msg: unknown;
  inboundPhoneNumberId?: BusinessPhoneNumberId | undefined;
};
