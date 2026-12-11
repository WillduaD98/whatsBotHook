// Types de la media de clientes: el acceso desde el panel (spec-00-F1: lo que se lee de BD para decidir si un archivo
// se sirve y con qué headers sale la respuesta) y la descarga desde Meta (media.service: allowlist y redirects).
import type { InferSchemaType } from "mongoose";
import type { Readable, Transform } from "stream";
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
 * - `MEDIA_DAILY_QUOTA`: interno de `downloadMedia` (spec-48), corta la descarga que pasa del tope diario del número.
 */
export type MediaErrorCode = "MEDIA_NOT_FOUND" | "MEDIA_REDIRECT_REJECTED" | "MEDIA_DAILY_QUOTA";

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

/** Lo que dice Graph de un media: su URL temporal de descarga y el peso que anuncia (`null` si no lo dio, spec-48). */
export type MetaMediaInfo = {
  url: string;
  fileSize: number | null;
};

/**
 * Entrada de `downloadMedia`: la URL temporal que dio Meta, el nombre con que se guarda, los bytes que todavía caben
 * en el tope diario del número (spec-48; sin él no hay corte) y, solo en tests, los orígenes permitidos (por defecto,
 * el servidor de media de Meta).
 */
export type MediaDownloadInput = {
  mediaUrl: string;
  filename: string;
  maxBytes?: number | undefined;
  allowedOrigins?: readonly string[] | undefined;
};

/**
 * Cómo salió una descarga: guardada (su llave `/uploads/<archivo>` y su peso), cortada porque se pasó de los bytes
 * que cabían (no queda nada en disco, spec-48) o fallida (rechazo, red, tiempo, escritura).
 */
export type MediaDownloadOutcome =
  | { status: "DOWNLOADED"; mediaUrl: string; bytes: number }
  | { status: "OVER_QUOTA" }
  | { status: "FAILED" };

/** Entrada de `createByteLimit`: los bytes que se dejan pasar (`undefined` = sin corte). */
export type ByteLimitInput = {
  maxBytes: number | undefined;
};

/**
 * Contador de una descarga: `stream` cuenta lo que pasa y corta con error si se pasa de `maxBytes`; `bytes` dice
 * cuánto pasó y `exceeded` si el corte fue por el tope (para distinguirlo de otra falla).
 */
export type ByteLimit = {
  stream: Transform;
  bytes: () => number;
  exceeded: () => boolean;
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

/**
 * Entrada de `writeStreamToFile`: el contenido que llega de Meta, el contador que corta si se pasa del tope
 * (spec-48) y la ruta física donde se escribe.
 */
export type StreamToFileInput = {
  source: Readable;
  byteLimit: Transform;
  filePath: string;
};

/** Headers de contenido con los que se responde un archivo de media. */
export type MediaContentHeaders = {
  contentType: string;
  contentDisposition: "inline" | "attachment";
};
