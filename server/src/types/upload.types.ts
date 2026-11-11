// Types de los uploads del panel (spec-00 F4): qué tipo de archivo es por su contenido real y qué acepta cada upload.

/** Tipos de archivo que se reconocen por sus primeros bytes (firma / "magic bytes"); fuente única de `FileKind`. */
export const FILE_KINDS = ["jpeg", "png", "webp", "mp4"] as const;

/** Tipo real de un archivo según su firma. `mp4` cubre también 3GP (misma caja `ftyp`). */
export type FileKind = (typeof FILE_KINDS)[number];

/** Revisión de contenido de un upload: qué buffers acepta y qué mensaje (400) sale si alguno no pasa. */
export type UploadContentCheck = {
    accepts: (buffer: Buffer) => boolean;
    invalidMessage: string;
};

/** Textos de error de un upload: 413 por tamaño, 400 por cantidad (solo arrays) y el genérico si multer no da mensaje. */
export type UploadErrorTexts = {
    tooLarge: string;
    tooMany?: string;
    fallback: string;
};

/** Opciones de un upload de 1 archivo. `maxBytes`/`mediaLabel` solo cambian el texto del 413 (default: imagen). */
export type SingleUploadOptions = {
    content: UploadContentCheck;
    maxBytes?: number;
    mediaLabel?: string;
};
