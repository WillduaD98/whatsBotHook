// Mensajes de un chat que el equipo ve y manda desde el panel: historial, texto libre y la plantilla con el video de
// ejemplo del comprobante. Sin req/res: lo llama messages.controller (§5, §7).
import fs from "fs/promises";
import path from "path";
import { resolveUploadsPath } from "../config/paths.js";
import { Message } from "../models/Message.js";
import { PAYMENT_PROOF_EXAMPLE_TEMPLATE } from "../shared/whatsappTemplates.constants.js";
import type {
  ChatMessagesInput,
  PanelTextInput,
  PaymentProofExampleInput,
  TemplateHeaderCopyInput
} from "../types/panelMessage.types.js";
import { makeUploadFilename } from "../utils/upload.js";
import { markPanelReply } from "./attention.service.js";
import { saveOutgoingMessage } from "./context.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { uploadImageMedia } from "./whatsappMediaUpload.service.js";
import { sendText } from "./whatsappMessage.service.js";
import { sendTemplateEjemploComprobantePago } from "./whatsappTemplates.service.js";

/** Historial del chat, del mensaje más viejo al más nuevo. */
export async function listChatMessages(input: ChatMessagesInput) {
  return Message.find({ waId: input.waId }).sort({ createdAt: 1 });
}

/**
 * Manda el texto por WhatsApp, lo guarda en el historial con el id que dio Meta y, si la conversación tiene solicitud
 * de atención, deja la hora de la respuesta del panel (spec-14 A4a: vuelve a correr su espera de 24 h). También deja
 * la hora del último mensaje del equipo (spec-34: cuenta como actividad para la limpieza de prospectos).
 */
export async function sendPanelText(input: PanelTextInput) {
  const { waId, text } = input;
  const messageId = await sendText({ to: waId, text });
  const now = new Date();
  const [saved] = await Promise.all([
    saveOutgoingMessage({ waId, text, ...(messageId ? { messageId } : {}) }),
    markPanelReply({ waId, now }),
    markTeamMessage({ waId, now })
  ]);
  return saved;
}

/**
 * Guarda una copia local del header (imagen o video) de una plantilla enviada, para que el panel pueda mostrar lo que
 * se mandó: Meta no deja descargar después el archivo que le subimos. Devuelve su URL pública.
 */
async function saveTemplateHeaderCopy(input: TemplateHeaderCopyInput): Promise<string> {
  const { file } = input;
  const uploadDir = resolveUploadsPath("template");
  await fs.mkdir(uploadDir, { recursive: true });
  const previewFilename = makeUploadFilename({ originalName: file.originalname, mimeType: file.mimetype, fallbackBase: "template-header" });
  await fs.writeFile(path.join(uploadDir, previewFilename), file.buffer);
  return `/uploads/template/${previewFilename}`;
}

/**
 * Plantilla ejemplo_comprobante_pago con el video que eligió el panel (sin variables): sube el video a Meta, manda la
 * plantilla y guarda la copia local en paralelo, y registra el mensaje en el historial del chat.
 */
export async function sendPaymentProofExample(input: PaymentProofExampleInput) {
  const { waId, file } = input;
  const filename = makeUploadFilename({ originalName: file.originalname, mimeType: file.mimetype, fallbackBase: "comprobante-pago-video" });
  const uploaded = await uploadImageMedia({ buffer: file.buffer, filename, mimeType: file.mimetype });

  const [messageId, mediaUrl] = await Promise.all([
    sendTemplateEjemploComprobantePago({ to: waId, mediaId: uploaded.id }),
    saveTemplateHeaderCopy({ file })
  ]);

  const [saved] = await Promise.all([
    saveOutgoingMessage({
      waId,
      text: "📹 Video: cómo hacer válido tu comprobante de pago",
      ...(messageId ? { messageId } : {}),
      type: "template",
      mediaUrl,
      mimeType: file.mimetype,
      metadata: { template: PAYMENT_PROOF_EXAMPLE_TEMPLATE }
    }),
    markTeamMessage({ waId, now: new Date() })
  ]);
  return saved;
}
