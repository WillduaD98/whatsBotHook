// Types de la media de clientes: el acceso desde el panel (spec-00-F1: lo que se lee de BD para decidir si un archivo
// se sirve y con qué headers sale la respuesta) y la descarga desde Meta (media.service: allowlist y redirects).
import type { InferSchemaType } from "mongoose";
import type { Readable } from "stream";
import type { Message } from "../models/Message.js";
import type { PaymentProof } from "../models/PaymentProof.js";
import type { WhatsAppMediaId } from "./whatsapp.types.js";

/** Entrada de `deleteMediaFiles`: los `mediaUrl` guardados en BD de los archivos que se borran (spec-34). */
export type MediaFilesDeleteInput = {
  mediaUrls: readonly string[];
};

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

/** Entrada de `MediaError`: qué desenlace de error fue (de él salen el texto y el código HTTP). */
export type MediaErrorInput = {
  mediaCode: MediaErrorCode;
};

/** Entrada de `locateMediaFile`: el nombre del archivo que pidió el panel (sin revisar todavía). */
export type MediaFileLocateInput = {
  filename: string;
};

/** Entrada de `getMediaUrl`: el id del media que mandó Meta en el webhook. */
export type MediaUrlRequestInput = {
  mediaId: WhatsAppMediaId;
};

/**
 * Entrada de `downloadMedia`: la URL temporal que dio Meta, el nombre con que se guarda y, solo en tests, los orígenes
 * permitidos (por defecto, el servidor de media de Meta).
 */
export type MediaDownloadInput = {
  mediaUrl: string;
  filename: string;
  allowedOrigins?: readonly string[] | undefined;
};

/** Entrada de `createRedirectGuard`: los orígenes a los que se permite seguir un redirect. */
export type RedirectGuardInput = {
  allowedOrigins: readonly string[];
};

/**
 * Guardia de redirects de una descarga: `beforeRedirect` es el callback que follow-redirects llama antes de pedir cada
 * destino (su `options` viene tipado laxo por la librería), y `rejectedHost` dice qué host se rechazó, si alguno.
 */
export type RedirectGuard = {
  beforeRedirect: (options: Record<string, unknown>) => void;
  rejectedHost: () => string | null;
};

/** Entrada de `logDownloadFailure`: el error atrapado y el host del redirect rechazado, si lo hubo. */
export type DownloadFailureLogInput = {
  error: unknown;
  rejectedRedirectHost: string | null;
};

/** Entrada de `writeStreamToFile`: el contenido que llega de Meta y la ruta física donde se escribe. */
export type StreamToFileInput = {
  source: Readable;
  filePath: string;
};

/** Headers de contenido con los que se responde un archivo de media. */
export type MediaContentHeaders = {
  contentType: string;
  contentDisposition: "inline" | "attachment";
};
