// Broadcasts del panel. Manual: lee destinatarios, guarda y sube las imágenes UNA vez, y manda con un pool de 5
// envíos en paralelo. Consejo semanal: sube el header una vez y manda la plantilla en secuencia (700 ms).
// En ambos, un destinatario que falla no detiene a los demás.
import fs from "fs/promises";
import path from "path";
import { resolveUploadsPath } from "../config/paths.js";
import { BroadcastError } from "../errors/BroadcastErrores.js";
import { buildAudienceFilter } from "../mappers/broadcastInput.mapper.js";
import { Conversation } from "../models/Conversation.js";
import type {
    BroadcastAudience,
    BroadcastImage,
    BroadcastRecipientLean,
    BroadcastResult,
    BroadcastUploadFile,
    DeliverBroadcastInput,
    DeliverWeeklyTipInput
} from "../types/broadcast.types.js";
import { sleep } from "../utils/sleep.js";
import { makeUploadFilename } from "../utils/upload.js";
import { saveOutgoingMessage } from "./context.service.js";
import {
    sendImage,
    sendTemplateConsejoSemanal,
    sendText,
    uploadImageMedia,
    uploadWhatsAppMediaImage
} from "./whatsapp.service.js";

/** Tope de destinatarios por broadcast (más → 400, antes de subir o mandar nada). */
const MAX_BROADCAST_RECIPIENTS = 5000;

/** Envíos simultáneos a Meta. */
const BROADCAST_CONCURRENCY = 5;

/** Máximo de `waId` fallidos que se reportan en la respuesta. */
const MAX_REPORTED_FAILURES = 50;

/** Pausa entre destinatarios del consejo semanal: las plantillas se mandan una por una, a este ritmo. */
const WEEKLY_TIP_SEND_DELAY_MS = 700;

/** Destinatarios de la audiencia (solo `waId`). Más de 5000 → `BroadcastError` (400). */
export async function findBroadcastRecipients(audience: BroadcastAudience): Promise<BroadcastRecipientLean[]> {
    const recipients = await Conversation.find(buildAudienceFilter(audience)).select("waId").lean<BroadcastRecipientLean[]>();
    if (recipients.length > MAX_BROADCAST_RECIPIENTS) throw new BroadcastError("TOO_MANY_RECIPIENTS");
    return recipients;
}

/** Guarda una imagen en `uploads/broadcast` y la sube a WhatsApp. Sin `id` de Meta = falla nuestra → 500. */
async function saveBroadcastImage(uploadDir: string, file: BroadcastUploadFile): Promise<BroadcastImage> {
    const filename = makeUploadFilename(file.originalname, file.mimetype, "image");
    await fs.writeFile(path.join(uploadDir, filename), file.buffer);

    const uploaded = await uploadImageMedia({ buffer: file.buffer, filename, mimeType: file.mimetype });
    if (!uploaded?.id) throw new Error("WhatsApp media upload returned no id");
    return { mediaId: uploaded.id, mediaUrl: `/uploads/broadcast/${filename}`, mimeType: file.mimetype };
}

/**
 * Guarda y sube cada imagen una sola vez (en orden, una tras otra). Si una falla, la excepción sube
 * y no se manda ningún mensaje. Sin imágenes no toca el disco.
 */
export async function saveBroadcastImages(files: BroadcastUploadFile[]): Promise<BroadcastImage[]> {
    if (files.length === 0) return [];
    const uploadDir = resolveUploadsPath("broadcast");
    await fs.mkdir(uploadDir, { recursive: true });

    const images: BroadcastImage[] = [];
    for (const file of files) {
        images.push(await saveBroadcastImage(uploadDir, file));
    }
    return images;
}

/** Manda a un destinatario: primero el texto (si hay), luego cada imagen en orden; cada envío queda registrado. */
async function sendToRecipient(waId: string, text: string, images: BroadcastImage[]): Promise<void> {
    if (text) {
        const apiRes = await sendText(waId, text);
        await saveOutgoingMessage({ waId, text, messageId: apiRes?.messages?.[0]?.id, type: "text" });
    }
    for (const image of images) {
        const apiRes = await sendImage(waId, image.mediaId);
        await saveOutgoingMessage({
            waId,
            text: "",
            messageId: apiRes?.messages?.[0]?.id,
            type: "image",
            mediaUrl: image.mediaUrl,
            mimeType: image.mimeType
        });
    }
}

/** Anota un destinatario fallido; solo los primeros 50 `waId` entran en `failures`. */
function recordFailure(result: BroadcastResult, waId: string): void {
    result.failed += 1;
    if (result.failures.length < MAX_REPORTED_FAILURES) result.failures.push(waId);
}

/**
 * Manda el broadcast a todos los destinatarios con un pool de 5 workers que comparten el índice.
 * Destinatario sin `waId` → se salta (no cuenta como enviado ni fallido).
 */
export async function deliverBroadcast(input: DeliverBroadcastInput): Promise<BroadcastResult> {
    const { audience, text, recipients, images } = input;
    const result: BroadcastResult = { audience, recipients: recipients.length, sent: 0, failed: 0, failures: [] };
    let nextIndex = 0;

    const worker = async (): Promise<void> => {
        while (nextIndex < recipients.length) {
            const waId = String(recipients[nextIndex]?.waId || "");
            nextIndex += 1;
            if (!waId) continue;
            try {
                await sendToRecipient(waId, text, images);
                result.sent += 1;
            } catch {
                recordFailure(result, waId);
            }
        }
    };

    await Promise.all(Array.from({ length: BROADCAST_CONCURRENCY }, () => worker()));
    return result;
}

/**
 * Sube a WhatsApp la imagen del header del consejo semanal y guarda una copia de preview en `uploads/template`
 * (pública, marketing). Devuelve el `mediaId` de Meta y la llave `/uploads/template/<archivo>` del preview.
 */
export async function uploadWeeklyTipHeader(file: BroadcastUploadFile): Promise<BroadcastImage> {
    const metaFilename = makeUploadFilename(file.originalname, file.mimetype, "weekly-tip-template");
    const mediaId = await uploadWhatsAppMediaImage({ buffer: file.buffer, filename: metaFilename, mimeType: file.mimetype });

    const uploadDir = resolveUploadsPath("template");
    await fs.mkdir(uploadDir, { recursive: true });
    const previewFilename = makeUploadFilename(file.originalname, file.mimetype, "template-header");
    await fs.writeFile(path.join(uploadDir, previewFilename), file.buffer);
    return { mediaId, mediaUrl: `/uploads/template/${previewFilename}`, mimeType: file.mimetype };
}

/** Manda la plantilla del consejo semanal a un destinatario y la registra como mensaje saliente `template`. */
async function sendWeeklyTipToRecipient(waId: string, header: BroadcastImage): Promise<void> {
    const apiRes = await sendTemplateConsejoSemanal(waId, header.mediaId);
    await saveOutgoingMessage({
        waId,
        text: "",
        messageId: apiRes?.messages?.[0]?.id,
        type: "template",
        mediaUrl: header.mediaUrl,
        mimeType: header.mimeType
    });
}

/**
 * Manda el consejo semanal en SECUENCIA (uno por uno, 700 ms entre destinatarios: ritmo de plantillas).
 * Destinatario sin `waId` → se salta sin pausa. Un fallo no detiene a los demás (máx. 50 en `failures`).
 */
export async function deliverWeeklyTip(input: DeliverWeeklyTipInput): Promise<BroadcastResult> {
    const { audience, recipients, header } = input;
    const result: BroadcastResult = { audience, recipients: recipients.length, sent: 0, failed: 0, failures: [] };

    for (const recipient of recipients) {
        const waId = String(recipient.waId || "").trim();
        if (!waId) continue;
        try {
            await sendWeeklyTipToRecipient(waId, header);
            result.sent += 1;
        } catch {
            recordFailure(result, waId);
        }
        await sleep(WEEKLY_TIP_SEND_DELAY_MS);
    }
    return result;
}
