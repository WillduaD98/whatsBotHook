// Types de los mensajes del chat: cómo se guardan (lean, el saliente y su estatus de entrega) y los que el equipo ve
// y manda desde el panel (historial de un chat, texto libre y el video de ejemplo del comprobante). Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { Message } from "../models/Message.js";
import type { panelTextBodySchema } from "../schemas/panelMessage.schema.js";
import type { GeoPoint } from "./coverage.types.js";
import type { MESSAGE_DELIVERY_STATUSES, MESSAGE_TYPES } from "../shared/message.constants.js";
import type { WaId, WhatsAppMessageId } from "./whatsapp.types.js";

/** Mensaje tal como está guardado en Mongo (derivado del modelo). */
export type MessageLean = InferSchemaType<typeof Message.schema> & {
  _id: Types.ObjectId;
};

/** Datos de plantilla de un mensaje saliente (`Message.metadata`): nombre, variables, tipo de recordatorio… */
export type OutgoingMessageMetadata = Record<string, unknown>;

/**
 * Entrada de `saveOutgoingMessage`: a quién, el texto y, si los hay, el id que dio Meta (si no, se genera uno), el
 * tipo, el adjunto y los datos de plantilla.
 */
export type OutgoingMessageRecordInput = {
  waId: WaId;
  text: string;
  messageId?: WhatsAppMessageId | undefined;
  type?: MessageLean["type"];
  mediaUrl?: string;
  mimeType?: string;
  caption?: string;
  metadata?: OutgoingMessageMetadata;
};

/** Tipo de un mensaje del historial: uno de `MESSAGE_TYPES` (spec-39). */
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** Estatus de entrega de un mensaje saliente: uno de `MESSAGE_DELIVERY_STATUSES`. */
export type MessageDeliveryStatus = (typeof MESSAGE_DELIVERY_STATUSES)[number];

/** Entrada de la regla de reemplazo del estatus: el que tiene el mensaje (si tiene) y el que llegó. */
export type DeliveryStatusChangeInput = {
  current: MessageLean["status"];
  next: MessageDeliveryStatus;
};

/** Entrada de `isDeliveryStatus`: el estatus tal como llegó en el webhook. */
export type DeliveryStatusTextInput = {
  status: string;
};

/** Un estatus de entrega ya revisado: uno de `MESSAGE_DELIVERY_STATUSES`. */
export type DeliveryStatusInput = {
  status: MessageDeliveryStatus;
};

/** Entrada del lugar de un estatus en el avance normal: el guardado (puede faltar) o el que llegó. */
export type DeliveryStatusRankInput = {
  status: MessageLean["status"];
};

/** Entrada de `toMessageDto`: el mensaje que se le manda al panel. */
export type MessageDtoInput = {
  message: MessageLean;
};

/**
 * Mensaje como lo recibe el panel (spec-08 D10, campos aprobados por WD): `id` en texto y `createdAt` ISO, sin `_id`,
 * `__v`, `updatedAt` ni el id de Meta. Un opcional que no está en el documento (o es `null`, como `metadata`) no sale.
 * `location` siempre sale: las coordenadas de una ubicación que mandó el cliente, o `null` (spec-28).
 */
export type MessageDto = {
  id: string;
  waId: WaId;
  direction: string;
  text: string;
  type?: string;
  mediaUrl?: string;
  mimeType?: string;
  caption?: string;
  metadata?: Record<string, unknown>;
  status?: string;
  location: GeoPoint | null;
  createdAt: string;
};

/** Entrada de `listChatMessages`: el chat (tal como llega en la ruta, sin normalizar). */
export type ChatMessagesInput = {
  waId: WaId;
};

/** Entrada de `toPanelTextRequest`: el body crudo del POST de texto libre. */
export type PanelTextBodyInput = {
  body: unknown;
};

/**
 * Entrada de `sendPanelText`: el body del texto libre ya validado con Zod (`waId` y `text` como texto, no vacíos);
 * el mapper ya normalizó el `waId`.
 */
export type PanelTextInput = z.output<typeof panelTextBodySchema>;

/** Lectura del POST de texto libre: lo que se manda, o el mensaje del 400. */
export type PanelTextRequestOutcome =
  | { ok: true; request: PanelTextInput }
  | { ok: false; message: string };

/** Archivo subido del header de una plantilla (lo llena multer en memoria). */
export type TemplateHeaderFile = Pick<Express.Multer.File, "originalname" | "mimetype" | "buffer">;

/** Entrada de `saveTemplateHeaderCopy`: el archivo del header que se mandó. */
export type TemplateHeaderCopyInput = {
  file: TemplateHeaderFile;
};

/** Entrada de `toPaymentProofExampleRequest`: el `waId` de la ruta y el video que subió el panel (si vino). */
export type PaymentProofExampleBodyInput = {
  waId: unknown;
  file: TemplateHeaderFile | undefined;
};

/** Entrada de `sendPaymentProofExample`: a quién se manda el video de ejemplo del comprobante y el archivo. */
export type PaymentProofExampleInput = {
  waId: WaId;
  file: TemplateHeaderFile;
};

/** Lectura del POST del video de ejemplo: lo que se manda, o el mensaje del 400. */
export type PaymentProofExampleRequestOutcome =
  | { ok: true; request: PaymentProofExampleInput }
  | { ok: false; message: string };
