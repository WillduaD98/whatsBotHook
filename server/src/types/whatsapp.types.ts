// Formas de los mensajes interactivos de WhatsApp (Graph API) que arma el bot y las entradas de los envíos que además
// los guardan en el historial del chat (flows/_shared.ts).
import type { SendOptions, WaId } from "../shared/whatsapp.types.js";
import type { ButtonId, MenuButton } from "./incomingMessage.types.js";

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

/** Un componente de plantilla tal como lo espera Graph. */
export type WhatsAppTemplateComponent =
  | { type: "header"; parameters: Array<WhatsAppTemplateImageParameter> }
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
