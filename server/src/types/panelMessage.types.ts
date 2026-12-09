// Types de los mensajes que el equipo ve y manda desde el panel (historial de un chat, texto libre y el video de
// ejemplo del comprobante). Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { Message } from "../models/Message.js";
import type { panelTextBodySchema } from "../schemas/panelMessage.schema.js";
import type { GeoPoint } from "./coverage.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Mensaje tal como está guardado en Mongo (derivado del modelo). */
export type MessageLean = InferSchemaType<typeof Message.schema> & {
  _id: Types.ObjectId;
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
