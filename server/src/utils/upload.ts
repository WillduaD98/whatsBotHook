// Helpers de archivos subidos desde el panel (broadcast, weekly-tip, plantillas): nombre seguro en disco y topes.
// Viven en utils/ para que los usen controllers y services sin que un service importe de controllers (§5).

/** Máximo de imágenes por broadcast. */
export const MAX_BROADCAST_IMAGES = 10;

/** Tope de tamaño por imagen subida desde el panel (5 MB). */
export const MAX_BROADCAST_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Nombre único y seguro para guardar en disco un archivo subido: `<timestamp>-<aleatorio>-<base>.<ext>`.
 * La base sale del nombre original saneado (o `fallbackBase`) y la extensión del MIME, no del nombre del cliente.
 */
export function makeUploadFilename(originalName: string, mimeType: string, fallbackBase: string): string {
    const safeBase = String(originalName || fallbackBase)
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9.\-_]/g, "")
        .slice(0, 80);
    const baseNoExt = safeBase.replace(/\.[a-z0-9]+$/i, "") || fallbackBase;
    const extFromMime = String(mimeType || "").split("/")[1] || "bin";
    const ext = extFromMime.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    return `${Date.now()}-${Math.random().toString(16).slice(2)}-${baseNoExt}.${ext}`;
}
