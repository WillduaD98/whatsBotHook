// Endpoints REST de los mensajes de un chat en el panel: historial, texto libre, recordatorio de pago y video de
// ejemplo del comprobante. Handlers delgados (§7): leen `req` con su mapper, delegan al service y responden el
// MessageDto (spec-08 D10). Los errores se loguean sin datos del cliente ni la respuesta de Meta (§22). El consejo
// semanal se eliminó (spec-08).
import type { Request, Response } from "express";
import { toMessageDto } from "../mappers/messageDto.mapper.js";
import { toPanelTextRequest, toPaymentProofExampleRequest } from "../mappers/panelMessage.mapper.js";
import { toPaymentReminderRequest } from "../mappers/paymentReminder.mapper.js";
import { listChatMessages, sendPanelText, sendPaymentProofExample as sendPaymentProofExampleTemplate } from "../services/panelMessages.service.js";
import { sendPaymentReminder as sendPaymentReminderTemplate } from "../services/paymentReminder.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("messages");

/** GET /api/messages/:waId: historial del chat, del más viejo al más nuevo. */
export const getMessages = async (req: Request, res: Response) => {
  try {
    const messages = await listChatMessages({ waId: req.params.waId ?? "" });
    return res.status(200).json(messages.map((message) => toMessageDto({ message })));
  } catch (error) {
    log.error("Error fetching messages", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error fetching messages" });
  }
};

/** POST /api/messages/send   body: { waId, text }. 400 si falta alguno. */
export const sendMessage = async (req: Request, res: Response) => {
  try {
    const request = toPanelTextRequest({ body: req.body });
    if (!request.ok) return res.status(400).json({ message: request.message });
    return res.status(200).json(toMessageDto({ message: await sendPanelText(request.request) }));
  } catch (error) {
    log.error("Error sending message", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error sending message" });
  }
};

/**
 * POST /api/chats/:waId/payment-proof-example   (FormData con `headerVideo`, ya validado por
 * templateVideoUploadMiddleware). Manda la plantilla ejemplo_comprobante_pago con ese video.
 */
export const sendPaymentProofExample = async (req: Request, res: Response) => {
  try {
    const request = toPaymentProofExampleRequest({ waId: req.params.waId, file: req.file });
    if (!request.ok) return res.status(400).json({ message: request.message });
    return res.status(200).json(toMessageDto({ message: await sendPaymentProofExampleTemplate(request.request) }));
  } catch (error) {
    log.error("Error sending ejemplo_comprobante_pago template", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error sending payment proof example template" });
  }
};

/**
 * POST /api/chats/:waId/payment-reminder   body: { tipo?, nombre?, fecha?, monto?, clabe?, referencia? }. 400 si
 * el tipo no existe o faltan los datos de su tipo.
 */
export const sendPaymentReminder = async (req: Request, res: Response) => {
  try {
    const request = toPaymentReminderRequest({ waId: req.params.waId, body: req.body });
    if (!request.ok) return res.status(400).json({ message: request.message });
    return res.status(200).json(toMessageDto({ message: await sendPaymentReminderTemplate(request.request) }));
  } catch (error) {
    log.error("Error sending payment reminder template", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error sending payment reminder template" });
  }
};
