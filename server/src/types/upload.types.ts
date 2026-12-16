// Types de los uploads del panel (spec-00 F4): qué tipo de archivo es por su contenido real, qué acepta cada upload y
// las entradas de las funciones de `routes/api/uploads.ts` y `utils/upload.ts`. Solo types (§2).
import type { Response } from "express";
import type multer from "multer";

/** Tipo real de un archivo según su firma ("magic bytes"). `mp4` cubre también 3GP (misma caja `ftyp`). */
export type FileKind = "jpeg" | "png" | "webp" | "mp4" | "pdf";

/** Entrada de las revisiones de `utils/fileSignature.ts`: el contenido del archivo. */
export type FileBufferInput = {
    buffer: Buffer;
};

/** Entrada de `hasFileKind`: el contenido del archivo y los tipos reales que se aceptan. */
export type FileKindsInput = FileBufferInput & {
    kinds: readonly FileKind[];
};

/** Entrada de `matchesAt`: el contenido, desde qué byte se compara y los bytes esperados. */
export type BytesAtInput = FileBufferInput & {
    offset: number;
    bytes: readonly number[];
};

/** Revisión de contenido de un upload: qué buffers acepta y qué mensaje (400) sale si alguno no pasa. */
export type UploadContentCheck = {
    accepts: (input: FileBufferInput) => boolean;
    invalidMessage: string;
};

/** Textos de error de un upload: 413 por tamaño y el genérico si multer no da mensaje. */
export type UploadErrorTexts = {
    tooLarge: string;
    fallback: string;
};

/** Opciones de un upload de 1 archivo. `maxBytes`/`mediaLabel` solo cambian el texto del 413 (`mediaLabel` default: imagen). */
export type SingleUploadOptions = {
    content: UploadContentCheck;
    maxBytes: number;
    mediaLabel?: string;
};

/**
 * Entrada de `createSingleFileUpload`: tope de tamaño, los mimetypes declarados que acepta (en minúsculas) y el
 * mensaje (400) si llega otro. `textFields` (spec-60): cuántos campos de texto acepta además del archivo y el tamaño de
 * cada uno; sin él, el default de multer, como siempre.
 */
export type SingleFileUploadInput = {
    maxBytes: number;
    acceptedMimeTypes: ReadonlySet<string>;
    rejectMessage: string;
    textFields?: UploadTextFieldsLimit;
};

/** Tope de los campos de texto de un upload: cuántos y de qué tamaño (bytes) cada uno. */
export type UploadTextFieldsLimit = {
    maxFields: number;
    maxFieldBytes: number;
};

/** Entrada de `multerSingleMiddleware`: el multer ya configurado, el campo del FormData y sus opciones. */
export type SingleUploadInput = SingleUploadOptions & {
    upload: multer.Multer;
    fieldName: string;
};

/** Entrada de `acceptsKinds`: los tipos reales que acepta el upload y el mensaje (400) si el archivo no es de ellos. */
export type ContentKindsInput = {
    kinds: readonly FileKind[];
    invalidMessage: string;
};

/** Entrada de `toMegabytes`: un tamaño en bytes. */
export type ByteSizeInput = {
    bytes: number;
};

/** Entrada de `sendUploadError`: la respuesta, el error que dio multer (o su `fileFilter`) y los textos del upload. */
export type UploadErrorResponseInput = {
    res: Response;
    error: Error | string;
    texts: UploadErrorTexts;
};

/**
 * Entrada de `makeUploadFilename`: el nombre original del archivo, su MIME declarado y la base que se usa si el nombre
 * no sirve (vacío o sin caracteres válidos).
 */
export type UploadFilenameInput = {
    originalName: string;
    mimeType: string;
    fallbackBase: string;
};
