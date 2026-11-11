// Types de los broadcasts del panel (POST /api/broadcast/send y /api/broadcast/weekly-tip): entrada parseada,
// imágenes ya subidas, destinatarios leídos de BD y el resumen que se devuelve.
import type { Request } from "express";
import type { FilterQuery, InferSchemaType } from "mongoose";
import type { Conversation } from "../models/Conversation.js";

/** Audiencias válidas de un broadcast; fuente única de la que se deriva `BroadcastAudience`. */
export const BROADCAST_AUDIENCES = ["SUSCRITO", "NO_SUSCRITO"] as const;

/** A quién va el broadcast: suscritos al programa o todos los demás. */
export type BroadcastAudience = (typeof BROADCAST_AUDIENCES)[number];

/** Forma persistida de `Conversation` (base para filtros y proyecciones). */
type ConversationShape = InferSchemaType<typeof Conversation.schema>;

/** Proyección `.lean()` de un destinatario: solo su `waId`. */
export type BroadcastRecipientLean = Pick<ConversationShape, "waId">;

/** Filtro de Mongo sobre `Conversation` que selecciona una audiencia. */
export type BroadcastAudienceFilter = FilterQuery<ConversationShape>;

/** Lo que se usa de un archivo que multer dejó en memoria (derivado de `Express.Multer.File`, no escrito a mano). */
export type BroadcastUploadFile = Pick<Express.Multer.File, "originalname" | "mimetype" | "size" | "buffer">;

/** Campos crudos del body multipart; se parsean de inmediato en `parseBroadcastInput`. */
export type BroadcastRequestBody = { confirm?: unknown; audience?: unknown; text?: unknown };

/** `req.files` tal como lo deja multer (array, mapa por campo o nada). */
export type BroadcastRequestFiles = Request["files"];

/** Entrada ya validada del broadcast: todas las reglas de negocio (400) pasaron. */
export type SendBroadcastInput = {
    audience: BroadcastAudience;
    /** Texto ya recortado; vacío si solo van imágenes. */
    text: string;
    files: BroadcastUploadFile[];
};

/** Imagen ya guardada en disco y subida a WhatsApp una sola vez, lista para mandarse a cada destinatario. */
export type BroadcastImage = {
    mediaId: string;
    /** Llave pública `/uploads/broadcast/<archivo>` (marketing, se sirve sin auth). */
    mediaUrl: string;
    mimeType: string;
};

/** Lo que necesita `deliverBroadcast` para mandar a todos. */
export type DeliverBroadcastInput = {
    audience: BroadcastAudience;
    text: string;
    recipients: BroadcastRecipientLean[];
    images: BroadcastImage[];
};

/** Entrada ya validada del consejo semanal por plantilla (POST /api/broadcast/weekly-tip). */
export type WeeklyTipBroadcastInput = {
    audience: BroadcastAudience;
    /** Imagen del header de la plantilla `headerImage`. */
    file: BroadcastUploadFile;
};

/**
 * Lo que necesita `deliverWeeklyTip`. `header` es la imagen ya subida a WhatsApp + su preview
 * en `/uploads/template/…` (misma forma que una imagen de broadcast).
 */
export type DeliverWeeklyTipInput = {
    audience: BroadcastAudience;
    recipients: BroadcastRecipientLean[];
    header: BroadcastImage;
};

/**
 * Resumen que responde el endpoint (200), igual para el broadcast manual y el consejo semanal.
 * `failures` trae como máximo 50 `waId`.
 */
export type BroadcastResult = {
    audience: BroadcastAudience;
    recipients: number;
    sent: number;
    failed: number;
    failures: string[];
};

/** Códigos de las reglas de negocio que rechazan un broadcast (400). */
export type BroadcastErrorCode =
    | "CONFIRM_REQUIRED"
    | "INVALID_AUDIENCE"
    | "CONTENT_REQUIRED"
    | "TEXT_TOO_LONG"
    | "TOO_MANY_IMAGES"
    | "INVALID_IMAGE_TYPE"
    | "INVALID_IMAGE_PAYLOAD"
    | "IMAGE_TOO_LARGE"
    | "TOO_MANY_RECIPIENTS"
    | "HEADER_IMAGE_REQUIRED";
