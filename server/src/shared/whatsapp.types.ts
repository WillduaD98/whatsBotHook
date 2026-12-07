// Types de WhatsApp que comparten varios dominios (bot, piloto, renovación, campañas). Solo types (§2).
import type { SchemaIssueField } from "./schema.types.js";

/**
 * Número de WhatsApp del cliente tal como lo manda Meta y lo guarda el bot (formato interno `52…`, sin `+`;
 * ver `normalizeTo`). Es dato personal (§18/§22): nunca va completo a los logs.
 */
export type WaId = string;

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
 * Objeto `interactive` del mensaje de "pedir ubicación" de WhatsApp: el texto y el botón "Enviar ubicación" que pone
 * Meta (spec-11, T7).
 */
export type WhatsAppLocationRequestInteractive = {
  type: "location_request_message";
  body: { text: string };
  action: { name: "send_location" };
};

/** Lo que se manda en un mensaje, sin el destino: su tipo y su contenido (hoy, solo el de "pedir ubicación"). */
export type WhatsAppOutgoingMessage = {
  type: "interactive";
  interactive: WhatsAppLocationRequestInteractive;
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
