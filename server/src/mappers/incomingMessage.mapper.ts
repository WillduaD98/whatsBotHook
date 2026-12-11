// Entiende un mensaje entrante de WhatsApp (spec-02 Fase 2, inventario P1–P5 y P7): lo lee con tolerancia desde el
// `unknown` del payload, saca texto/botón/adjunto, calcula con qué nombre se guarda el archivo y cómo queda en el
// historial, y cuándo lo mandó el cliente (spec-53). Funciones puras: sin BD ni red (la descarga vive en
// incomingMedia.service). Los lectores tolerantes del `unknown` viven en utils/unknownReaders.ts (spec-06 E1b).
import { inboundMessageTimeSchema } from "../schemas/inboundMessageTime.schema.js";
import { SHARED_LOCATION_TEXT } from "../shared/incomingMessage.constants.js";
import { PROSPECT_STAGE } from "../shared/prospect.constants.js";
import type { GeoPoint } from "../types/coverage.types.js";
import type {
  AttachmentTextInput,
  ConversationSnapshot,
  ConversationSnapshotInput,
  ConversationStageInput,
  DocumentExtensionInput,
  ImageExtensionInput,
  InboundInteractiveReply,
  InboundSentAtInput,
  InboundLocation,
  InboundMediaAttachment,
  InboundMessageWithTypeInput,
  InboundTemplateButton,
  InboundWhatsAppMessage,
  IncomingAttachmentText,
  IncomingMediaDownload,
  IncomingMessageRecord,
  IncomingMessageRecordInput,
  IncomingTextAndButton,
  InteractiveContentInput,
  MediaFilenameInput,
  TemplateButtonContentInput
} from "../types/incomingMessage.types.js";
import type { TextInput } from "../types/text.types.js";
import type { UnknownValueInput } from "../types/unknownReaders.types.js";
import type { IncomingContent } from "../types/whatsapp.types.js";
import { keepLowercaseAlphanumeric } from "../utils/normalize.js";
import { readField, readRecord, readString } from "../utils/unknownReaders.js";

/** Palabra que, dentro del texto, pide información (en minúsculas y sin acentos). */
const INFORMATION_WORD = "informacion";

/** Botón de plantilla (`msg.button`). */
function readTemplateButton(input: UnknownValueInput): InboundTemplateButton | undefined {
  const raw = readRecord(input);
  if (!raw) return undefined;
  return { payload: readString({ value: raw.payload }), text: readString({ value: raw.text }) };
}

/** Respuesta interactiva: `button_reply` y, si no hay, `list_reply`. */
function readInteractiveReply(input: UnknownValueInput): InboundInteractiveReply | undefined {
  const replyValue = readField({ source: input.value, key: "button_reply" }) || readField({ source: input.value, key: "list_reply" });
  const reply = readRecord({ value: replyValue });
  if (!reply) return undefined;
  return { id: readString({ value: reply.id }), title: readString({ value: reply.title }) };
}

/** Foto o documento (`msg.image` / `msg.document`). */
function readMediaAttachment(input: UnknownValueInput): InboundMediaAttachment | undefined {
  const raw = readRecord(input);
  if (!raw) return undefined;
  return {
    id: readString({ value: raw.id }),
    mimeType: readString({ value: raw.mime_type }),
    caption: readString({ value: raw.caption }),
    filename: readString({ value: raw.filename })
  };
}

/** Ubicación (`msg.location`): las coordenadas se convierten con `Number`, como antes. */
function readLocation(input: UnknownValueInput): InboundLocation | undefined {
  const raw = readRecord(input);
  if (!raw) return undefined;
  return { latitude: Number(raw.latitude), longitude: Number(raw.longitude) };
}

/**
 * Lee el mensaje crudo de Meta con narrowing manual (sin Zod, §17 pendiente). Tolerante: lo que falte o no tenga
 * la forma esperada queda `undefined`; nunca lanza ni rechaza un mensaje.
 */
export function parseInboundMessage(input: UnknownValueInput): InboundWhatsAppMessage {
  const raw = input.value;
  return {
    type: readString({ value: readField({ source: raw, key: "type" }) }),
    textBody: readString({ value: readField({ source: readField({ source: raw, key: "text" }), key: "body" }) }),
    button: readTemplateButton({ value: readField({ source: raw, key: "button" }) }),
    interactiveReply: readInteractiveReply({ value: readField({ source: raw, key: "interactive" }) }),
    image: readMediaAttachment({ value: readField({ source: raw, key: "image" }) }),
    document: readMediaAttachment({ value: readField({ source: raw, key: "document" }) }),
    location: readLocation({ value: readField({ source: raw, key: "location" }) })
  };
}

/**
 * Cuándo mandó el cliente el mensaje, según Meta (`timestamp`, validado con Zod; spec-53). Si no viene o no es válido,
 * la hora de proceso que da quien llama.
 */
export function readInboundSentAt(input: InboundSentAtInput): Date {
  const parsed = inboundMessageTimeSchema.safeParse(input.value);
  return parsed.success ? parsed.data : input.fallback;
}

/** Botón de plantilla sin texto (P2): el texto es el payload (o el texto del botón) y ese mismo es el id. */
function readTemplateButtonContent(input: TemplateButtonContentInput): IncomingTextAndButton {
  const { button } = input;
  const text = String(button?.payload || button?.text || "").trim();
  return {
    text,
    interactiveBtnId: text || undefined,
    interactiveBtnTitle: String(button?.text || "").trim() || undefined
  };
}

/** Botón/lista del bot sin texto (P3): id y título de la respuesta; el texto es el título (o el id). */
function readInteractiveContent(input: InteractiveContentInput): IncomingTextAndButton {
  const { reply } = input;
  const interactiveBtnTitle = String(reply?.title || "").trim() || undefined;
  return {
    text: String(interactiveBtnTitle || reply?.id || "").trim(),
    interactiveBtnId: String(reply?.id || "").trim() || undefined,
    interactiveBtnTitle
  };
}

/** Texto, id y título del botón (P1–P3). */
function readTextAndButton(input: InboundMessageWithTypeInput): IncomingTextAndButton {
  const { message, type } = input;
  const text = (message.textBody || "").trim();
  if (!text && type === "button") return readTemplateButtonContent({ button: message.button });
  if (!text && type === "interactive") return readInteractiveContent({ reply: message.interactiveReply });
  return { text, interactiveBtnId: undefined, interactiveBtnTitle: undefined };
}

/** Ajustes de foto/documento (P4–P5): el caption de la foto reemplaza al texto; el nombre del documento lo llena si falta. */
function applyAttachmentText(input: AttachmentTextInput): IncomingAttachmentText {
  const { message, type, text } = input;
  if (type === "image" && message.image) {
    const caption = message.image.caption;
    return { text: caption ? caption : text, mimeType: message.image.mimeType, caption };
  }
  if (type === "document" && message.document) {
    const filename = message.document.filename;
    return { text: !text && filename ? filename : text, mimeType: message.document.mimeType, caption: filename };
  }
  return { text, mimeType: undefined, caption: undefined };
}

/** Lo que dice el mensaje (P1–P5 sin la descarga): tipo, texto, botón tocado y datos del adjunto. */
export function readIncomingContent(message: InboundWhatsAppMessage): IncomingContent {
  const type = message.type || "text";
  const { text, interactiveBtnId, interactiveBtnTitle } = readTextAndButton({ message, type });
  return { type, interactiveBtnId, interactiveBtnTitle, ...applyAttachmentText({ message, type, text }) };
}

/** Extensión de una foto: lo que va después de `/` en el MIME, o `jpg`. */
export function imageExtension(input: ImageExtensionInput): string {
  return input.mimeType?.split("/")[1] || "jpg";
}

/** Extensión de un documento: la del nombre, si no la del MIME, si no `bin`; en minúsculas y solo `[a-z0-9]`. */
export function documentExtension(input: DocumentExtensionInput): string {
  const { filename, mimeType } = input;
  const extFromName = typeof filename === "string" && filename.includes(".") ? filename.split(".").pop() : undefined;
  const extFromMime = mimeType?.split("/")[1];
  const extRaw = (extFromName || extFromMime || "bin").toString().toLowerCase();
  return keepLowercaseAlphanumeric({ text: extRaw }) || "bin";
}

/** Adjunto que hay que bajar (P4–P5), o `null` si el mensaje no trae foto/documento con id. */
export function mediaDownloadFor(input: InboundMessageWithTypeInput): IncomingMediaDownload | null {
  const { message, type } = input;
  if (type === "image" && message.image?.id) {
    return { kind: "image", mediaId: message.image.id, extension: imageExtension({ mimeType: message.image.mimeType }) };
  }
  if (type === "document" && message.document?.id) {
    const { id, filename, mimeType } = message.document;
    return { kind: "document", mediaId: id, extension: documentExtension({ filename, mimeType }) };
  }
  return null;
}

/** Nombre con que se guarda el archivo descargado: `<waId>-<timestamp>-<mediaId>.<ext>`. */
export function buildMediaFilename(input: MediaFilenameInput): string {
  const { waId, mediaId, extension, timestamp } = input;
  return `${waId}-${timestamp}-${mediaId}.${extension}`;
}

/** El punto de una ubicación de WhatsApp con los nombres del resto del sistema (`lat`/`lng`). */
export function toGeoPoint(input: InboundLocation): GeoPoint {
  return { lat: input.latitude, lng: input.longitude };
}

/**
 * Texto del historial (P7): una ubicación se guarda como "📍 Ubicación compartida" (spec-28); un botón tocado, como
 * `Botón: <título>` y, si el título ≠ id, `Botón: <título> (<id>)`.
 */
export function savedIncomingText(content: IncomingContent): string {
  const { type, interactiveBtnId, interactiveBtnTitle, text } = content;
  if (type === "location") return SHARED_LOCATION_TEXT;
  if ((type !== "interactive" && type !== "button") || !interactiveBtnId) return text;
  const label = interactiveBtnTitle || interactiveBtnId;
  const suffix = interactiveBtnTitle && interactiveBtnTitle !== interactiveBtnId ? ` (${interactiveBtnId})` : "";
  return `Botón: ${label}${suffix}`;
}

/**
 * Datos para guardar el mensaje entrante (P7): los opcionales solo se incluyen si existen. Las coordenadas solo van si
 * las dos son números válidos: Mongo rechaza un `NaN` y el mensaje se perdería del historial (spec-28).
 */
export function buildIncomingMessageRecord(input: IncomingMessageRecordInput): IncomingMessageRecord {
  const { waId, messageId, content, mediaUrl, mediaBytes, mediaRejected, location } = input;
  const hasLocation = location !== undefined && Number.isFinite(location.lat) && Number.isFinite(location.lng);
  return {
    waId,
    text: savedIncomingText(content),
    type: content.type,
    ...(messageId ? { messageId } : {}),
    ...(mediaUrl ? { mediaUrl } : {}),
    ...(mediaBytes !== undefined ? { mediaBytes } : {}),
    ...(mediaRejected ? { mediaRejected } : {}),
    ...(content.mimeType ? { mimeType: content.mimeType } : {}),
    ...(content.caption ? { caption: content.caption } : {}),
    ...(hasLocation ? { location } : {})
  };
}

/**
 * Foto de la conversación (P6): etapa `"start"` y `lastIntent` vacío por default; `slots` solo si es objeto; estado de
 * la solicitud de atención personalizada, `null` si no tiene una.
 */
export function toConversationSnapshot(input: ConversationSnapshotInput): ConversationSnapshot {
  const { conversation } = input;
  return {
    stage: conversation?.stage || "start",
    lastIntent: conversation?.lastIntent || "",
    slots: readRecord({ value: conversation?.slots }),
    attentionStatus: conversation?.attention?.status ?? null,
    clienteVerificado: conversation?.clienteVerificado === true
  };
}

/** La conversación va a medio flujo de prospectos (spec-11): ahí no aplican los atajos de texto. */
export function isInBotFlow(input: ConversationStageInput): boolean {
  return input.stage === PROSPECT_STAGE;
}

/**
 * El texto (forma `menuCandidate`: minúsculas y sin acentos) pide información ("quiero información", "Informacion"):
 * entra al flujo de prospectos igual que una palabra de campaña (E27).
 */
export function asksForInformation(input: TextInput): boolean {
  return input.text.includes(INFORMATION_WORD);
}
