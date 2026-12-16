// Uploads del panel en memoria (multer): video del header de plantilla, CSV de créditos e imagen de nivel. Doble
// filtro (spec-00 F4): primero el mimetype declarado (fileFilter) y, ya con el buffer en memoria, el CONTENIDO real
// (firma de bytes). Errores → 413 por tamaño o 400 legible. Envío masivo y consejo semanal se eliminaron (spec-08).
import multer from "multer";
import type { RequestHandler } from "express";
import {
  MAX_CREDITS_CSV_SIZE_BYTES,
  MAX_CREDITS_CSV_TEXT_FIELDS,
  MAX_HOOK_IMAGE_SIZE_BYTES,
  MAX_TEMPLATE_VIDEO_SIZE_BYTES
} from "../../shared/limits.constants.js";
import { HOOK_IMAGE_FORMATS } from "../../shared/pilotoTemplates.constants.js";
import type {
  ByteSizeInput,
  ContentKindsInput,
  SingleFileUploadInput,
  SingleUploadInput,
  UploadContentCheck,
  UploadErrorResponseInput,
  UploadErrorTexts
} from "../../types/upload.types.js";
import { hasFileKind, isLikelyText } from "../../utils/fileSignature.js";

/** Formatos de video que acepta WhatsApp en el header de una plantilla (con códec H.264 + AAC). */
const TEMPLATE_VIDEO_MIMETYPES = new Set(["video/mp4", "video/3gpp"]);

/** Mimetypes declarados con los que llega un CSV de créditos. */
const CREDITS_CSV_MIMETYPES = new Set(["text/csv", "application/vnd.ms-excel"]);

/** MB enteros para los textos de error. */
function toMegabytes(input: ByteSizeInput): number {
  return Math.floor(input.bytes / (1024 * 1024));
}

/** Revisión de contenido que acepta solo los tipos reales `kinds`. */
function acceptsKinds(input: ContentKindsInput): UploadContentCheck {
  const { kinds, invalidMessage } = input;
  return { accepts: ({ buffer }) => hasFileKind({ buffer, kinds }), invalidMessage };
}

const HOOK_IMAGE_CONTENT = acceptsKinds({ kinds: ["jpeg", "png"], invalidMessage: "El archivo no es una imagen válida (JPG o PNG)." });
const VIDEO_CONTENT = acceptsKinds({ kinds: ["mp4"], invalidMessage: "El archivo no es un video válido (MP4 o 3GP)." });
const CSV_CONTENT: UploadContentCheck = { accepts: isLikelyText, invalidMessage: "El archivo no es un CSV de texto válido." };

/**
 * Multer de 1 archivo en memoria (no se guarda en disco aquí) con tope de tamaño y primer filtro por el mimetype
 * declarado (en minúsculas): si no lo acepta, se rechaza con `rejectMessage`. Con `textFields`, también topa los campos
 * de texto (cuántos y su tamaño); sin él, el default de multer.
 */
function createSingleFileUpload(input: SingleFileUploadInput): multer.Multer {
  const { maxBytes, acceptedMimeTypes, rejectMessage, textFields } = input;
  const textLimits = textFields ? { fields: textFields.maxFields, fieldSize: textFields.maxFieldBytes } : {};
  return multer({
    storage: multer.memoryStorage(),
    limits: { files: 1, fileSize: maxBytes, ...textLimits },
    fileFilter: (_req, file, cb) => {
      if (acceptedMimeTypes.has(file.mimetype.toLowerCase())) return cb(null, true);
      cb(new Error(rejectMessage));
    }
  });
}

/** Video del header de una plantilla. */
const templateVideoUpload = createSingleFileUpload({
  maxBytes: MAX_TEMPLATE_VIDEO_SIZE_BYTES,
  acceptedMimeTypes: TEMPLATE_VIDEO_MIMETYPES,
  rejectMessage: "Solo se permiten videos MP4 o 3GP"
});

/** CSV de créditos. */
const creditsCsvUpload = createSingleFileUpload({
  maxBytes: MAX_CREDITS_CSV_SIZE_BYTES,
  acceptedMimeTypes: CREDITS_CSV_MIMETYPES,
  rejectMessage: "Only CSV files are allowed",
  textFields: { maxFields: MAX_CREDITS_CSV_TEXT_FIELDS, maxFieldBytes: MAX_CREDITS_CSV_SIZE_BYTES }
});

/** Imagen de nivel, el encabezado de prox_credito_gancho (campo "imagen" del FormData): solo JPG/PNG, como pide Meta. */
const levelImageUpload = createSingleFileUpload({
  maxBytes: MAX_HOOK_IMAGE_SIZE_BYTES,
  acceptedMimeTypes: new Set(Object.keys(HOOK_IMAGE_FORMATS)),
  rejectMessage: "Solo se permiten imágenes JPG o PNG"
});

/**
 * Responde el error de multer: tamaño → 413; cualquier otro MulterError (campo o archivo de más, campo demasiado largo,
 * campo inesperado) → 400 con el texto genérico en español, nunca el de multer en inglés (spec-60); el Error del
 * fileFilter → 400 con su mensaje. El `string` solo existe porque Express permite `next("route")`.
 */
function sendUploadError(input: UploadErrorResponseInput): void {
  const { res, error, texts } = input;
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    res.status(tooLarge ? 413 : 400).json({ message: tooLarge ? texts.tooLarge : texts.fallback });
    return;
  }
  const message = (typeof error === "string" ? "" : error.message) || texts.fallback;
  res.status(400).json({ message });
}

/**
 * Middleware de 1 archivo: multer + revisión de contenido (400 si no pasa). Sin archivo no revisa nada:
 * el handler decide si era obligatorio. `maxBytes`/`mediaLabel` solo cambian el texto del 413.
 */
function multerSingleMiddleware(input: SingleUploadInput): RequestHandler {
  const { upload, fieldName, content, maxBytes, mediaLabel = "Imagen" } = input;
  const texts: UploadErrorTexts = {
    tooLarge: `${mediaLabel} demasiado grande. Máximo ${toMegabytes({ bytes: maxBytes })}MB.`,
    fallback: `Error al subir ${mediaLabel.toLowerCase()}`
  };
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (error?: Error | string) => {
      if (error) return sendUploadError({ res, error, texts });
      if (req.file && !content.accepts({ buffer: req.file.buffer })) {
        return res.status(400).json({ message: content.invalidMessage });
      }
      return next();
    });
  };
}

/** Video del header de la plantilla ejemplo_comprobante_pago (campo `headerVideo`, MP4/3GP hasta 16MB). */
export const templateVideoUploadMiddleware = multerSingleMiddleware({
  upload: templateVideoUpload,
  fieldName: "headerVideo",
  content: VIDEO_CONTENT,
  maxBytes: MAX_TEMPLATE_VIDEO_SIZE_BYTES,
  mediaLabel: "Video"
});

/** CSV de créditos (campo `file`, hasta 5MB, contenido de texto). */
export const creditsCsvUploadMiddleware = multerSingleMiddleware({
  upload: creditsCsvUpload,
  fieldName: "file",
  content: CSV_CONTENT,
  maxBytes: MAX_CREDITS_CSV_SIZE_BYTES,
  mediaLabel: "Archivo"
});

/** Imagen de un nivel del cliente, la del gancho de renovación de ese nivel (campo `imagen`, JPG/PNG, spec-55). */
export const levelImageUploadMiddleware = multerSingleMiddleware({
  upload: levelImageUpload,
  fieldName: "imagen",
  content: HOOK_IMAGE_CONTENT,
  maxBytes: MAX_HOOK_IMAGE_SIZE_BYTES
});
