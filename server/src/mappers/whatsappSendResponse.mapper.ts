// Lectura de la respuesta de Graph al mandar un mensaje (frontera, §17): de la respuesta cruda solo interesa el id que
// Meta le dio al mensaje. Se valida con Zod (`schemas/whatsappSendResponse.schema.ts`), sin `any` ni `as`. Puro: el
// rastro en el log cuando no cumple lo deja el service.
import { whatsappSendResponseSchema } from "../schemas/whatsappSendResponse.schema.js";
import type { UnknownValueInput } from "../shared/unknownReaders.types.js";
import type { SentMessageIdOutcome } from "../shared/whatsapp.types.js";
import { toSchemaIssueFields } from "../utils/schemaIssues.js";

/**
 * Id del mensaje enviado (`messages[0].id` de la respuesta de Graph), o los problemas de schema (solo código y ruta)
 * si la respuesta no tiene esa forma.
 */
export function readSentMessageId(input: UnknownValueInput): SentMessageIdOutcome {
  const parsed = whatsappSendResponseSchema.safeParse(input.value);
  if (!parsed.success) return { ok: false, issues: toSchemaIssueFields({ error: parsed.error }) };
  const [firstMessage] = parsed.data.messages;
  return firstMessage ? { ok: true, messageId: firstMessage.id } : { ok: false, issues: [] };
}
