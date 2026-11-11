// Uploads del panel en memoria (multer): broadcast, consejo semanal, header de plantilla (imagen/video),
// CSV de créditos e imagen del gancho. Doble filtro (spec-00 F4): primero el mimetype declarado (fileFilter)
// y, ya con el buffer en memoria, el CONTENIDO real (firma de bytes). Errores → 413 por tamaño o 400 legible.
import multer from "multer";
import type { RequestHandler, Response } from "express";
import { GANCHO_IMAGEN_MAX_BYTES, isGanchoImagenMimeType } from "../../shared/pilotoTemplates.constants.js";
import type {
  FileKind,
  SingleUploadOptions,
  UploadContentCheck,
  UploadErrorTexts
} from "../../types/upload.types.js";
import { hasFileKind, isLikelyText } from "../../utils/fileSignature.js";
import { MAX_BROADCAST_IMAGES, MAX_BROADCAST_IMAGE_SIZE_BYTES } from "../../utils/upload.js";

type FileFilter = NonNullable<multer.Options["fileFilter"]>;

// WhatsApp acepta videos de hasta 16MB y solo en estos formatos (con códec H.264 + AAC).
const MAX_TEMPLATE_VIDEO_SIZE_BYTES = 16 * 1024 * 1024;
const TEMPLATE_VIDEO_MIMETYPES = new Set(["video/mp4", "video/3gpp"]);

const MAX_CREDITS_CSV_SIZE_BYTES = 5 * 1024 * 1024;
const CREDITS_CSV_MIMETYPES = new Set(["text/csv", "application/vnd.ms-excel"]);

/** MB enteros para los textos de error. */
function toMegabytes(bytes: number): number {
  return Math.floor(bytes / (1024 * 1024));
}

/** Revisión de contenido que acepta solo los tipos reales `kinds`. */
function acceptsKinds(kinds: readonly FileKind[], invalidMessage: string): UploadContentCheck {
  return { accepts: (buffer) => hasFileKind(buffer, kinds), invalidMessage };
}

const IMAGE_CONTENT = acceptsKinds(["jpeg", "png", "webp"], "El archivo no es una imagen válida (JPG, PNG o WebP).");
const GANCHO_IMAGE_CONTENT = acceptsKinds(["jpeg", "png"], "El archivo no es una imagen válida (JPG o PNG).");
const VIDEO_CONTENT = acceptsKinds(["mp4"], "El archivo no es un video válido (MP4 o 3GP).");
const CSV_CONTENT: UploadContentCheck = { accepts: isLikelyText, invalidMessage: "El archivo no es un CSV de texto válido." };

/** Primer filtro de imágenes: mimetype declarado `image/*`. */
const imageMimeFilter: FileFilter = (_req, file, cb) => {
  if (file.mimetype.toLowerCase().startsWith("image/")) return cb(null, true);
  cb(new Error("Only image files are allowed"));
};

/** Config de upload de imágenes en memoria (broadcast, consejo semanal, header de plantilla): solo cambia el tope de archivos. */
function createImageUpload(maxFiles: number): multer.Multer {
  return multer({
    storage: multer.memoryStorage(),
    limits: { files: maxFiles, fileSize: MAX_BROADCAST_IMAGE_SIZE_BYTES },
    fileFilter: imageMimeFilter
  });
}

const broadcastUpload = createImageUpload(MAX_BROADCAST_IMAGES);
const weeklyTipUpload = createImageUpload(MAX_BROADCAST_IMAGES);
const weeklyTipTemplateUpload = createImageUpload(1);

// Recibe 1 solo video en memoria (no se guarda en disco aquí) para el header de una plantilla.
const templateVideoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_TEMPLATE_VIDEO_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (TEMPLATE_VIDEO_MIMETYPES.has(file.mimetype.toLowerCase())) return cb(null, true);
    cb(new Error("Solo se permiten videos MP4 o 3GP"));
  }
});

const creditsCsvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_CREDITS_CSV_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (CREDITS_CSV_MIMETYPES.has(file.mimetype.toLowerCase())) return cb(null, true);
    cb(new Error("Only CSV files are allowed"));
  }
});

// Imagen fija del encabezado de prox_credito_gancho (campo "imagen" del FormData): solo JPG/PNG, como pide Meta.
const ganchoImagenUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: GANCHO_IMAGEN_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (isGanchoImagenMimeType(file.mimetype.toLowerCase())) return cb(null, true);
    cb(new Error("Solo se permiten imágenes JPG o PNG"));
  }
});

/**
 * Responde el error de multer: tamaño → 413; cantidad (si hay texto) → 400; el resto → 400 con el mensaje
 * del error (MulterError o el Error del fileFilter). El `string` solo existe porque Express permite `next("route")`.
 */
function sendUploadError(res: Response, err: Error | string, texts: UploadErrorTexts): void {
  const code = err instanceof multer.MulterError ? err.code : "";
  if (code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ message: texts.tooLarge });
    return;
  }
  const message = code === "LIMIT_FILE_COUNT" && texts.tooMany
    ? texts.tooMany
    : (typeof err === "string" ? "" : err.message) || texts.fallback;
  res.status(400).json({ message });
}

/** Middleware de N archivos: multer + revisión de contenido; uno inválido rechaza la petición entera (400). */
function multerArrayMiddleware(
  upload: multer.Multer,
  fieldName: string,
  maxFiles: number,
  content: UploadContentCheck
): RequestHandler {
  const texts: UploadErrorTexts = {
    tooLarge: `Imagen demasiado grande. Máximo ${toMegabytes(MAX_BROADCAST_IMAGE_SIZE_BYTES)}MB por imagen.`,
    tooMany: `Demasiadas imágenes. Máximo ${maxFiles}.`,
    fallback: "Error al subir imágenes"
  };
  return (req, res, next) => {
    upload.array(fieldName, maxFiles)(req, res, (err?: Error | string) => {
      if (err) return sendUploadError(res, err, texts);
      const files = Array.isArray(req.files) ? req.files : [];
      if (!files.every((file) => content.accepts(file.buffer))) {
        return res.status(400).json({ message: content.invalidMessage });
      }
      return next();
    });
  };
}

/**
 * Middleware de 1 archivo: multer + revisión de contenido (400 si no pasa). Sin archivo no revisa nada:
 * el handler decide si era obligatorio. `maxBytes`/`mediaLabel` solo cambian el texto del 413.
 */
function multerSingleMiddleware(upload: multer.Multer, fieldName: string, options: SingleUploadOptions): RequestHandler {
  const { content, maxBytes = MAX_BROADCAST_IMAGE_SIZE_BYTES, mediaLabel = "Imagen" } = options;
  const texts: UploadErrorTexts = {
    tooLarge: `${mediaLabel} demasiado grande. Máximo ${toMegabytes(maxBytes)}MB.`,
    fallback: `Error al subir ${mediaLabel.toLowerCase()}`
  };
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err?: Error | string) => {
      if (err) return sendUploadError(res, err, texts);
      if (req.file && !content.accepts(req.file.buffer)) {
        return res.status(400).json({ message: content.invalidMessage });
      }
      return next();
    });
  };
}

/** Imágenes del broadcast manual (campo `images`, hasta 10). */
export const broadcastUploadMiddleware = multerArrayMiddleware(broadcastUpload, "images", MAX_BROADCAST_IMAGES, IMAGE_CONTENT);

/** Imágenes del consejo semanal (campo `images`, hasta 10). */
export const weeklyTipUploadMiddleware = multerArrayMiddleware(weeklyTipUpload, "images", MAX_BROADCAST_IMAGES, IMAGE_CONTENT);

/** Imagen del header de la plantilla del consejo semanal (campo `headerImage`). */
export const weeklyTipTemplateUploadMiddleware = multerSingleMiddleware(weeklyTipTemplateUpload, "headerImage", {
  content: IMAGE_CONTENT
});

/** Video del header de la plantilla ejemplo_comprobante_pago (campo `headerVideo`, MP4/3GP hasta 16MB). */
export const templateVideoUploadMiddleware = multerSingleMiddleware(templateVideoUpload, "headerVideo", {
  content: VIDEO_CONTENT,
  maxBytes: MAX_TEMPLATE_VIDEO_SIZE_BYTES,
  mediaLabel: "Video"
});

/** CSV de créditos (campo `file`, hasta 5MB, contenido de texto). */
export const creditsCsvUploadMiddleware = multerSingleMiddleware(creditsCsvUpload, "file", {
  content: CSV_CONTENT,
  maxBytes: MAX_CREDITS_CSV_SIZE_BYTES,
  mediaLabel: "Archivo"
});

/** Imagen fija del gancho de renovación (campo `imagen`, JPG/PNG). */
export const ganchoImagenUploadMiddleware = multerSingleMiddleware(ganchoImagenUpload, "imagen", {
  content: GANCHO_IMAGE_CONTENT,
  maxBytes: GANCHO_IMAGEN_MAX_BYTES
});
