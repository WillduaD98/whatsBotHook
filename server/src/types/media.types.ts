// Types del acceso a media de clientes desde el panel (spec-00-F1): lo que se lee de BD para decidir
// si un archivo se sirve y con qué headers sale la respuesta.
import type { InferSchemaType } from "mongoose";
import type { Message } from "../models/Message.js";
import type { PaymentProof } from "../models/PaymentProof.js";

/**
 * Proyección `.lean()` del registro (mensaje o comprobante) que apunta a un archivo de media.
 * Derivada de ambos modelos: solo se lee el `mimeType` con el que se va a servir.
 */
export type RegisteredMediaLean =
  | Pick<InferSchemaType<typeof Message.schema>, "mimeType">
  | Pick<InferSchemaType<typeof PaymentProof.schema>, "mimeType">;

/**
 * Códigos de error de media.
 * - `MEDIA_NOT_FOUND`: panel; uno solo a propósito: inválido, no registrado o ausente se ven igual (no revelar por qué).
 * - `MEDIA_REDIRECT_REJECTED`: interno de `downloadMedia` (F6b2), aborta un redirect fuera de la allowlist; nunca llega al cliente.
 */
export type MediaErrorCode = "MEDIA_NOT_FOUND" | "MEDIA_REDIRECT_REJECTED";

/** Headers de contenido con los que se responde un archivo de media. */
export type MediaContentHeaders = {
  contentType: string;
  contentDisposition: "inline" | "attachment";
};
