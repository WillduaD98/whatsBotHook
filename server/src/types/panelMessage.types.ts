// Types de los mensajes del chat: cómo se guardan (lean, el saliente y su estatus de entrega) y los que el equipo ve
// y manda desde el panel (historial de un chat, texto libre y el video de ejemplo del comprobante). Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { Message } from "../models/Message.js";
import type { chatPageQuerySchema, panelTextBodySchema } from "../schemas/panelMessage.schema.js";
import type { GeoPoint } from "./coverage.types.js";
import type { CreditNumber } from "./creditNumber.types.js";
import type { INBOUND_MEDIA_REJECTIONS, MESSAGE_DELIVERY_STATUSES, MESSAGE_TYPES } from "../shared/message.constants.js";
import type { WaId, WhatsAppMessageId } from "./whatsapp.types.js";

/** Datos de plantilla de un mensaje saliente (`Message.metadata`): nombre, variables, tipo de recordatorio… */
export type OutgoingMessageMetadata = Record<string, unknown>;

/**
 * Mensaje tal como está guardado en Mongo (derivado del modelo). `metadata` es un objeto libre en el schema (Mongoose
 * lo infiere como `any`); aquí se tipa con su forma real (spec-40).
 */
export type MessageLean = Omit<InferSchemaType<typeof Message.schema>, "metadata"> & {
  _id: Types.ObjectId;
  metadata?: OutgoingMessageMetadata | null;
};

/**
 * Error de entrega que dio Meta (spec-40): el `code` y el `title` de Meta y su detalle (`error_data.details`, texto de
 * Meta; `null` si no lo dio). Se guarda en `Message.deliveryError` solo con el estatus "failed"; nunca va a los logs.
 */
export type MessageDeliveryError = {
  code: number;
  title: string;
  details: string | null;
};

/** El error de entrega como lo ve el panel (spec-40, spec-44): el code y el título de Meta, sin el detalle. */
export type MessageDeliveryErrorDto = Pick<MessageDeliveryError, "code" | "title">;

/** Entrada de `toDeliveryErrorDto`: el error de entrega guardado, si lo hay. */
export type DeliveryErrorDtoInput = {
  deliveryError: MessageDeliveryErrorDto | null | undefined;
};

/** Entrada de `toMessageDeliveryError`: el código y el título de Meta y su detalle, si lo dio (sin recortar). */
export type MessageDeliveryErrorInput = {
  code: number;
  title: string;
  details: string | undefined;
};

/**
 * Entrada de `saveOutgoingMessage`: a quién, el texto y, si los hay, el id que dio Meta (si no, se genera uno), el
 * tipo, el adjunto y los datos de plantilla. `numeroCredito` solo en un recordatorio mandado desde la Cartera
 * (spec-40); con `deliveryError` (Meta rechazó el envío) se guarda como "failed" con ese error; sin él, como "sent".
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
  numeroCredito?: CreditNumber | undefined;
  deliveryError?: MessageDeliveryError | undefined;
};

/** Tipo de un mensaje del historial: uno de `MESSAGE_TYPES` (spec-39). */
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** Por qué no se guardó el archivo de un mensaje entrante: uno de `INBOUND_MEDIA_REJECTIONS` (spec-48). */
export type InboundMediaRejection = (typeof INBOUND_MEDIA_REJECTIONS)[number];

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
 * `location` siempre sale: las coordenadas de una ubicación que mandó el cliente, o `null` (spec-28). `deliveryError`
 * también: el code y el título de Meta si no se entregó, o `null` (spec-44).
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
  mediaRejected?: InboundMediaRejection;
  metadata?: Record<string, unknown>;
  status?: string;
  deliveryError: MessageDeliveryErrorDto | null;
  location: GeoPoint | null;
  createdAt: string;
};

/**
 * Entrada de `listChatPage` (spec-49): el chat (tal como llega en la ruta, sin normalizar, como antes), el id del
 * mensaje más viejo que ya tiene el panel (`null`: la página más reciente) y cuántos traer.
 */
export type ChatPageInput = {
  waId: WaId;
  before: string | null;
  limit: number;
};

/** Entrada de `toChatPageInput`: el `waId` de la ruta y la consulta cruda (`req.query`). */
export type ChatPageRequestInput = {
  waId: string | undefined;
  query: unknown;
};

/** Consulta de la página ya validada (Zod). */
export type ChatPageQuery = z.output<typeof chatPageQuerySchema>;

/** Dónde quedó el mensaje `before`: su fecha y su id (el desempate cuando dos tienen la misma fecha). */
export type ChatCursorLean = {
  _id: Types.ObjectId;
  createdAt: Date;
};

/** Entrada de `olderThanFilter`: el chat y el cursor desde donde se piden los anteriores. */
export type ChatOlderFilterInput = {
  waId: WaId;
  cursor: ChatCursorLean;
};

/** Una página del chat: sus mensajes del más viejo al más nuevo y si quedan anteriores. */
export type ChatPage = {
  messages: MessageLean[];
  hasMore: boolean;
};

/** Entrada de `toChatPageDto`: la página leída de la base. */
export type ChatPageDtoInput = {
  page: ChatPage;
};

/** La página como la recibe el panel (spec-49): `{ messages, hasMore }`. */
export type ChatPageDto = {
  messages: MessageDto[];
  hasMore: boolean;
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
