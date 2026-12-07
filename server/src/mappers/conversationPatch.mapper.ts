// Lectura del body del PATCH de una conversación desde el panel: lista blanca de campos (§23 API3). El body se valida
// con Zod (`schemas/conversationPatch.schema.ts`); aquí queda la regla "sin ningún campo → 400". Puro, sin BD.
import { conversationPatchBodySchema } from "../schemas/conversationPatch.schema.js";
import type { ConversationPatchBodyInput, ConversationPatchOutcome } from "../types/conversation.types.js";

/** Respuesta cuando el body no trae ningún campo que el panel pueda cambiar. */
const NO_FIELDS_TO_UPDATE: ConversationPatchOutcome = { ok: false, message: "No fields to update" };

/**
 * Los campos que el panel puede cambiar (`stage`, `verificationStatus`), solo los que llegaron como texto o número
 * (→ texto); cualquier otro campo o valor se ignora. Sin ninguno (o un body que no es objeto) → 400 "No fields to
 * update". Rareza r5 (deuda, WD spec-08): los valores no se validan contra una lista.
 */
export function toConversationPanelPatch(input: ConversationPatchBodyInput): ConversationPatchOutcome {
  const parsed = conversationPatchBodySchema.safeParse(input.body);
  if (!parsed.success) return NO_FIELDS_TO_UPDATE;
  const { stage, verificationStatus } = parsed.data;
  if (stage === undefined && verificationStatus === undefined) return NO_FIELDS_TO_UPDATE;
  return {
    ok: true,
    patch: {
      ...(stage !== undefined ? { stage } : {}),
      ...(verificationStatus !== undefined ? { verificationStatus } : {})
    }
  };
}
