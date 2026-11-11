// sleep vive en utils/ para que también lo usen los flujos; se re-exporta para no cambiar a quien ya lo importa de aquí.
export { sleep } from "../utils/sleep.js";

export function parseBoolean(v: unknown): boolean {
    if (v === true) return true;
    if (v === false) return false;
    const s = String(v || '').trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes" || s === "si" || s === "sí";
}

// Igual que sleep: viven en utils/ (los usa también broadcast.service) y se re-exportan para no cambiar a quien ya los importa de aquí.
export { makeUploadFilename, MAX_BROADCAST_IMAGES, MAX_BROADCAST_IMAGE_SIZE_BYTES } from "../utils/upload.js";
