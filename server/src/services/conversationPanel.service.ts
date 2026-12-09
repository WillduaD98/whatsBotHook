// Acceso a datos de las conversaciones que usa el panel: la lista de chats y los cambios que hace el equipo, cada una
// con el crédito ligado a su teléfono (spec-16). Sin req/res: lo llama conversations.controller (§5, §7).
import { creditContactOf } from "../mappers/credit.mapper.js";
import { Conversation } from "../models/Conversation.js";
import type {
  ConversationCreditsInput,
  ConversationDtoInput,
  ConversationListRow,
  UpdateConversationFromPanelInput
} from "../types/conversation.types.js";
import { updateConversationState } from "./context.service.js";
import { buildConversationListPipeline } from "./conversationListPipeline.js";
import { readCreditNamesByWaId } from "./credit.service.js";

/** Cada conversación con el crédito ligado a su teléfono: una sola lectura de créditos para toda la lista. */
async function withCreditContacts(input: ConversationCreditsInput): Promise<ConversationDtoInput[]> {
  const contacts = await readCreditNamesByWaId({ waIds: input.conversations.map((conversation) => conversation.waId) });
  return input.conversations.map((conversation) => ({ conversation, creditContact: creditContactOf({ contacts, waId: conversation.waId }) }));
}

/** Todas las conversaciones, de la más reciente a la más vieja, cada una con los datos de su último mensaje y su crédito. */
export async function listConversationsForPanel(): Promise<ConversationDtoInput[]> {
  const conversations = await Conversation.aggregate<ConversationListRow>(buildConversationListPipeline());
  return withCreditContacts({ conversations });
}

/**
 * Escribe los campos que cambió el equipo y devuelve la conversación actualizada (la escritura es atómica, §12) con
 * su crédito; `null` si no existe.
 */
export async function updateConversationFromPanel(input: UpdateConversationFromPanelInput): Promise<ConversationDtoInput | null> {
  const conversation = await updateConversationState({ waId: input.waId, patch: input.patch });
  if (!conversation) return null;
  const [withCredit] = await withCreditContacts({ conversations: [conversation] });
  return withCredit ?? null;
}
