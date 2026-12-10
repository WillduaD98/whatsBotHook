// Acceso a datos de las conversaciones que usa el panel: la lista de chats y los cambios que hace el equipo, cada una
// con el crédito ligado a su teléfono (spec-16) y su bloqueo activo para el sello del chat (spec-35). Sin req/res: lo
// llama conversations.controller (§5, §7).
import { activeBlockOf, toBlocksByWaId } from "../mappers/contactBlock.mapper.js";
import { creditContactOf } from "../mappers/credit.mapper.js";
import { Conversation } from "../models/Conversation.js";
import type {
  ConversationDtoInput,
  ConversationExtrasInput,
  ConversationListRow,
  UpdateConversationFromPanelInput
} from "../types/conversation.types.js";
import { readActiveBlocks } from "./contactBlock.service.js";
import { updateConversationState } from "./context.service.js";
import { buildConversationListPipeline } from "./conversationListPipeline.js";
import { readCreditNamesByWaId } from "./credit.service.js";

/**
 * Cada conversación con el crédito ligado a su teléfono y su bloqueo activo: una sola lectura de créditos y una de
 * bloqueos para toda la lista, en paralelo.
 */
async function withContactExtras(input: ConversationExtrasInput): Promise<ConversationDtoInput[]> {
  const waIds = input.conversations.map((conversation) => conversation.waId);
  const [contacts, blocks] = await Promise.all([readCreditNamesByWaId({ waIds }), readActiveBlocks({ waIds })]);
  const blocksByWaId = toBlocksByWaId({ blocks });
  return input.conversations.map((conversation) => ({
    conversation,
    creditContact: creditContactOf({ contacts, waId: conversation.waId }),
    block: activeBlockOf({ blocks: blocksByWaId, waId: conversation.waId })
  }));
}

/** Todas las conversaciones, de la más reciente a la más vieja, cada una con los datos de su último mensaje y su crédito. */
export async function listConversationsForPanel(): Promise<ConversationDtoInput[]> {
  const conversations = await Conversation.aggregate<ConversationListRow>(buildConversationListPipeline());
  return withContactExtras({ conversations });
}

/**
 * Escribe los campos que cambió el equipo y devuelve la conversación actualizada (la escritura es atómica, §12) con
 * su crédito y su bloqueo; `null` si no existe.
 */
export async function updateConversationFromPanel(input: UpdateConversationFromPanelInput): Promise<ConversationDtoInput | null> {
  const conversation = await updateConversationState({ waId: input.waId, patch: input.patch });
  if (!conversation) return null;
  const [withExtras] = await withContactExtras({ conversations: [conversation] });
  return withExtras ?? null;
}
