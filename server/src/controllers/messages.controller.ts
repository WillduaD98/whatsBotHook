// Endpoints REST de los mensajes de un chat en el panel: historial, texto libre, recordatorio de pago y video de
// ejemplo del comprobante. Handlers delgados (§7): leen `req` con su mapper, delegan al service y responden el
// MessageDto (spec-08 D10). No traducen errores (§9): las rutas los registran con `asyncHandler`, así un DomainError
// sale del errorHandler con su status (el rechazo de WhatsApp como 502 `META_SEND_FAILED`, spec-40) y cualquier otra
// falla como su 500 genérico, logueado sin datos del cliente ni la respuesta de Meta (§22). El consejo semanal se
// eliminó (spec-08).
import type { Request, Response } from "express";
import { toChatPageDto, toMessageDto } from "../mappers/messageDto.mapper.js";
import { toChatPageInput, toPanelTextRequest, toPaymentProofExampleRequest } from "../mappers/panelMessage.mapper.js";
import { toPaymentReminderRequest } from "../mappers/paymentReminder.mapper.js";
import {
  listChatPage,
  sendPanelText,
  sendPaymentProofExample as sendPaymentProofExampleTemplate
} from "../services/panelMessages.service.js";
import { sendPaymentReminder as sendPaymentReminderTemplate } from "../services/paymentReminder.service.js";

/**
 * GET /api/messages/:waId?before=<id>&limit=: una página del chat (spec-49), `{ messages, hasMore }`, del más viejo
 * al más nuevo. Consulta mal formada → 400.
 */
export async function getMessages(req: Request, res: Response) {
  const page = await listChatPage(toChatPageInput({ waId: req.params.waId, query: req.query }));
  return res.status(200).json(toChatPageDto({ page }));
}

/** POST /api/messages/send   body: { waId, text }. 400 si falta alguno. */
export async function sendMessage(req: Request, res: Response) {
  const request = toPanelTextRequest({ body: req.body });
  if (!request.ok) return res.status(400).json({ message: request.message });
  return res.status(200).json(toMessageDto({ message: await sendPanelText(request.request) }));
}

/**
 * POST /api/chats/:waId/payment-proof-example   (FormData con `headerVideo`, ya validado por
 * templateVideoUploadMiddleware). Manda la plantilla ejemplo_comprobante_pago con ese video.
 */
export async function sendPaymentProofExample(req: Request, res: Response) {
  const request = toPaymentProofExampleRequest({ waId: req.params.waId, file: req.file });
  if (!request.ok) return res.status(400).json({ message: request.message });
  return res.status(200).json(toMessageDto({ message: await sendPaymentProofExampleTemplate(request.request) }));
}

/**
 * POST /api/chats/:waId/payment-reminder   body: { tipo?, nombre?, fecha?, monto?, clabe?, referencia? }. 400 si
 * el tipo no existe o faltan los datos de su tipo. Si WhatsApp no aceptó el mensaje, el errorHandler responde 502
 * `META_SEND_FAILED` con el code y el título de Meta, igual que en la Cartera (spec-40).
 */
export async function sendPaymentReminder(req: Request, res: Response) {
  const request = toPaymentReminderRequest({ waId: req.params.waId, body: req.body });
  if (!request.ok) return res.status(400).json({ message: request.message });
  return res.status(200).json(toMessageDto({ message: await sendPaymentReminderTemplate(request.request) }));
}
