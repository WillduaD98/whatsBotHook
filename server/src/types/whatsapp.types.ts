// Types de WhatsApp (spec-15: un concepto = un archivo, todo en types/): ids de Meta, el número del cliente, desde
// qué número del negocio sale un envío, los botones y el contenido de un mensaje entrante, las formas de los mensajes
// interactivos y plantillas de Graph que arma el bot, y las entradas de los envíos que además los guardan en el
// historial del chat (flows/_shared.ts). Solo types (§2).
import type { z } from "zod";
import type { whatsappMediaUploadResponseSchema } from "../schemas/whatsappMediaUpload.schema.js";
import type { SchemaIssueField } from "./schema.types.js";

/**
 * Número de WhatsApp del cliente tal como lo manda Meta y lo guarda el bot (formato interno `52…`, sin `+`;
 * ver `normalizeTo`). Es dato personal (§18/§22): nunca va completo a los logs.
 */
export type WaId = string;

/**
 * Quién manda una plantilla de la Cartera (spec-50 E3, Q2): una persona del panel (`TEAM`, deja la hora del último
 * mensaje del equipo, spec-34) o el barrido automático de recordatorios (`SWEEP`, no la deja).
 */
export type TemplateSender = "TEAM" | "SWEEP";

/** Entrada de `normalizeTo` y `waIdVariants` (utils/normalize.ts): un número de WhatsApp en cualquier formato. */
export type WaIdInput = {
  waId: WaId;
};

/** Entrada de `waIdListVariants` (utils/normalize.ts): varios números de WhatsApp. */
export type WaIdListInput = {
  waIds: readonly WaId[];
};

/**
 * Id que Meta le da a cada mensaje de WhatsApp, entrante o saliente (el "wamid", p. ej. `wamid.HBgM…`). En los
 * entrantes es la llave contra duplicados de la cola (spec-07); en los salientes, la que liga un aviso de entrega o
 * lectura con su mensaje.
 */
export type WhatsAppMessageId = string;

/**
 * Id que Meta le da al número de WhatsApp del NEGOCIO que recibió o mandó el mensaje (`metadata.phone_number_id`).
 * No es el teléfono del cliente (ese es `WaId`).
 */
export type BusinessPhoneNumberId = string;

/**
 * Desde qué número del negocio sale un mensaje: el que recibió el mensaje del cliente (viene del webhook) o, si no
 * viene, el número de siempre de la configuración.
 */
export type SendOptions = {
  senderPhoneNumberId?: BusinessPhoneNumberId | undefined;
};

/**
 * Lectura del id de un mensaje enviado en la respuesta de Graph: el id, o los problemas de schema si Meta respondió
 * con otra forma (para dejar rastro en el log, sin valores).
 */
export type SentMessageIdOutcome =
  | { ok: true; messageId: WhatsAppMessageId }
  | { ok: false; issues: SchemaIssueField[] };

/** Id que Meta le da a un archivo adjunto (foto, documento): con él se pide la URL de descarga a la Graph API. */
export type WhatsAppMediaId = string;

/**
 * Id de un botón o una opción de lista del bot (`NAV_MENU`, `MENU_FAQ`, `PRS_PRIVACY_ACCEPT`…): lo pone el bot al mandar el
 * mensaje interactivo y Meta lo devuelve cuando el cliente lo toca. Texto libre de hasta 256 caracteres (Meta).
 */
export type ButtonId = string;

/** Botón de un mensaje interactivo del bot. */
export type MenuButton = {
  id: ButtonId;
  title: string;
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

/**
 * Objeto `interactive` del mensaje de "pedir ubicación" de WhatsApp: el texto y el botón "Enviar ubicación" que pone
 * Meta (spec-11, T7).
 */
export type WhatsAppLocationRequestInteractive = {
  type: "location_request_message";
  body: { text: string };
  action: { name: "send_location" };
};

/** Un botón de respuesta de un mensaje interactivo, como lo pide Graph. */
export type WhatsAppReplyButton = {
  type: "reply";
  reply: MenuButton;
};

/** Objeto `interactive` de un mensaje con botones (1 a 3). */
export type WhatsAppButtonsInteractive = {
  type: "button";
  body: WhatsAppInteractiveBody;
  action: { buttons: WhatsAppReplyButton[] };
};

/** Objeto `template` de un mensaje: el nombre de la plantilla, su idioma y sus parámetros. */
export type WhatsAppTemplatePayload = {
  name: string;
  language: { code: string };
  components: WhatsAppTemplateComponent[];
};

/**
 * Lo que se manda en un mensaje, sin el destino: su tipo y su contenido (texto, botones, lista, "pedir ubicación" o
 * plantilla).
 */
export type WhatsAppOutgoingMessage =
  | { type: "text"; text: { body: string } }
  | {
      type: "interactive";
      interactive: WhatsAppLocationRequestInteractive | WhatsAppButtonsInteractive | WhatsAppListInteractive;
    }
  | { type: "template"; template: WhatsAppTemplatePayload };

/** Entrada de `sendText`: a quién, el texto y desde qué número del negocio. */
export type SendTextInput = SendOptions & {
  to: WaId;
  text: string;
};

/** Entrada de `sendButtons`: a quién, el texto, de 1 a 3 botones y desde qué número del negocio. */
export type SendButtonsInput = SendOptions & {
  to: WaId;
  bodyText: string;
  buttons: readonly MenuButton[];
};

/** Entrada de `sendList`: a quién, la lista y desde qué número del negocio. */
export type SendListInput = SendOptions & {
  to: WaId;
  list: WhatsAppListInput;
};

/** Entrada de `sendTemplate`: a quién, la plantilla con sus parámetros y desde qué número del negocio. */
export type SendTemplateInput = SendOptions & {
  to: WaId;
  template: WhatsAppTemplateInput;
};

/** Entrada de `sendTemplateEjemploComprobantePago`: a quién, el id del video ya subido a Meta y desde qué número. */
export type PaymentProofExampleTemplateInput = SendOptions & {
  to: WaId;
  mediaId: string;
};

/** Entrada de `uploadImageMedia`: el archivo (imagen o video) y desde qué número del negocio. */
export type MediaUploadInput = SendOptions & {
  buffer: Buffer;
  filename: string;
  mimeType: string;
};

/** Una parte del cuerpo multipart de la subida: sus cabeceras y su contenido. */
export type MultipartPart = {
  headers: string;
  content: Buffer;
};

/** Entrada del armado del cuerpo multipart: sus partes, en orden. */
export type MultipartBodyInput = {
  parts: readonly MultipartPart[];
};

/** Lo que devuelve la subida de un archivo a Meta: su mediaId. */
export type UploadedMedia = z.output<typeof whatsappMediaUploadResponseSchema>;

/** El cuerpo multipart ya armado y el separador que va en su `Content-Type`. */
export type MultipartBody = {
  body: Buffer;
  boundary: string;
};

/** Entrada de `postWhatsAppMessage`: a quién, desde qué número del negocio (o el de siempre) y qué mensaje. */
export type PostWhatsAppMessageInput = {
  to: WaId;
  senderPhoneNumberId: BusinessPhoneNumberId | undefined;
  message: WhatsAppOutgoingMessage;
};

/** Entrada de `sendLocationRequest`: a quién, desde qué número del negocio y el texto que acompaña al botón. */
export type SendLocationRequestInput = Omit<PostWhatsAppMessageInput, "message"> & {
  body: string;
};

/** Una opción de la lista. Límites de Meta: id ≤ 200, title ≤ 24, description ≤ 72 caracteres. */
export type WhatsAppListRow = {
  id: ButtonId;
  title: string;
  description?: string;
};

/**
 * Lista interactiva de una sola sección (hasta 10 opciones; para más de 3, porque los botones solo dejan 3).
 * Límites de Meta: bodyText ≤ 1024, buttonText ≤ 20, sectionTitle ≤ 24 caracteres.
 */
export type WhatsAppListInput = {
  bodyText: string;
  buttonText: string;
  rows: WhatsAppListRow[];
  sectionTitle?: string;
};

/**
 * Plantilla de Meta a enviar: parámetros de texto del body (en orden {{1}}, {{2}}, …) y, si su encabezado lleva
 * variable, el mediaId (encabezado de imagen) o el texto de su {{1}} (encabezado de texto; numera aparte del body).
 */
export type WhatsAppTemplateInput = {
  name: string;
  bodyParams: string[];
  headerImageId?: string;
  headerText?: string;
};

/** Parámetro de imagen de un encabezado de plantilla: el mediaId ya subido a Meta. */
export type WhatsAppTemplateImageParameter = {
  type: "image";
  image: { id: string };
};

/** Parámetro de texto de una plantilla (variable `{{n}}` del encabezado o del body). */
export type WhatsAppTemplateTextParameter = {
  type: "text";
  text: string;
};

/** Parámetro de video de un encabezado de plantilla: el mediaId ya subido a Meta. */
export type WhatsAppTemplateVideoParameter = {
  type: "video";
  video: { id: string };
};

/** Un componente de plantilla tal como lo espera Graph. */
export type WhatsAppTemplateComponent =
  | { type: "header"; parameters: Array<WhatsAppTemplateImageParameter> }
  | { type: "header"; parameters: Array<WhatsAppTemplateVideoParameter> }
  | { type: "header"; parameters: Array<WhatsAppTemplateTextParameter> }
  | { type: "body"; parameters: Array<WhatsAppTemplateTextParameter> };

/** Texto principal de un mensaje interactivo de Graph. */
export type WhatsAppInteractiveBody = {
  text: string;
};

/** Una sección de la lista interactiva: título opcional y sus opciones. */
export type WhatsAppListSection = {
  title?: string;
  rows: WhatsAppListRow[];
};

/** Acción de la lista interactiva: el texto del botón que la abre y sus secciones. */
export type WhatsAppListAction = {
  button: string;
  sections: Array<WhatsAppListSection>;
};

/** Objeto `interactive` de tipo list tal como lo espera Graph. */
export type WhatsAppListInteractive = {
  type: "list";
  body: WhatsAppInteractiveBody;
  action: WhatsAppListAction;
};

/** A quién se le manda un mensaje y, si viene, desde qué número del negocio (base de las entradas de los envíos). */
export type LoggedSendTarget = {
  waId: WaId;
  opts?: SendOptions | undefined;
};

/** Entrada de `sendTextAndLog`: a quién, el texto y desde qué número del negocio. */
export type SendTextAndLogInput = LoggedSendTarget & {
  text: string;
};

/** Entrada de `sendButtonsAndLog`: a quién, el cuerpo, sus botones (1 a 3, límite de Meta) y desde qué número. */
export type SendButtonsAndLogInput = LoggedSendTarget & {
  body: string;
  buttons: readonly MenuButton[];
};

/** Entrada de `sendListAndLog`: a quién, la lista y desde qué número del negocio. */
export type SendListAndLogInput = LoggedSendTarget & {
  list: WhatsAppListInput;
};
