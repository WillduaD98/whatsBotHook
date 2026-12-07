// Acceso a datos de las conversaciones que usa el panel: la lista de chats y los cambios que hace el equipo. Sin
// req/res: lo llama conversations.controller (§5, §7).
import { Conversation } from "../models/Conversation.js";
import type { ConversationListRow, UpdateConversationFromPanelInput } from "../types/conversation.types.js";
import { updateConversationState } from "./context.service.js";
import { buildConversationListPipeline } from "./conversationListPipeline.js";

/** Todas las conversaciones, de la más reciente a la más vieja, cada una con los datos de su último mensaje. */
export async function listConversationsForPanel(): Promise<ConversationListRow[]> {
  return Conversation.aggregate<ConversationListRow>(buildConversationListPipeline());
}

/** Escribe los campos que cambió el equipo y devuelve la conversación actualizada (la escritura es atómica, §12). */
export async function updateConversationFromPanel(input: UpdateConversationFromPanelInput) {
  return updateConversationState(input.waId, input.patch);
}
