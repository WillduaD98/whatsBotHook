// Endpoints REST de las conversaciones del panel: la lista de chats y los cambios que hace el equipo (etapa y estado
// de verificación). Handlers delgados (§7): leen `req`, delegan y responden el ConversationDto (spec-08 D10). Las
// rutas llevan `requireAuth` (§23).
import type { Request, Response } from "express";
import { toConversationDto } from "../mappers/conversationDto.mapper.js";
import { toConversationPanelPatch } from "../mappers/conversationPatch.mapper.js";
import { listConversationsForPanel, updateConversationFromPanel } from "../services/conversationPanel.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("conversations");

/** GET /api/conversations: la lista de chats, de la más reciente a la más vieja. */
export const getConversations = async (_req: Request, res: Response) => {
  try {
    const conversations = await listConversationsForPanel();
    return res.status(200).json(conversations.map((conversation) => toConversationDto({ conversation })));
  } catch (error) {
    log.error("Error fetching conversations", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error fetching conversations" });
  }
};

/** PATCH /api/conversations/:waId   body: { stage?, verificationStatus? }. 400 si no trae ninguno. */
export const updateConversation = async (req: Request, res: Response) => {
  try {
    const request = toConversationPanelPatch({ body: req.body });
    if (!request.ok) return res.status(400).json({ message: request.message });

    const updated = await updateConversationFromPanel({ waId: req.params.waId ?? "", patch: request.patch });
    return res.status(200).json(updated ? toConversationDto({ conversation: updated }) : null);
  } catch (error) {
    log.error("Error updating conversation", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error updating conversation" });
  }
};
