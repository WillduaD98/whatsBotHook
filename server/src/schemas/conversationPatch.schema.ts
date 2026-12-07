// Schema de Zod del body del PATCH de una conversación desde el panel (spec-08). `z.object` descarta cualquier otra
// clave del body (lista blanca, §23 API3).
import { z } from "zod";
import { textOrNumberSchema } from "./common.schema.js";

/** Largo máximo de una etapa o un estado de verificación. */
const MAX_CONVERSATION_FIELD_LENGTH = 100;

/** Un campo que el panel puede cambiar: texto o número (→ texto); cualquier otra cosa se ignora (borde WD). */
const panelEditableFieldSchema = textOrNumberSchema({ maxLength: MAX_CONVERSATION_FIELD_LENGTH }).optional().catch(undefined);

/** Body del PATCH: solo `stage` y `verificationStatus`. Rareza r5 (deuda): los valores no se validan contra una lista. */
export const conversationPatchBodySchema = z.object({
  stage: panelEditableFieldSchema,
  verificationStatus: panelEditableFieldSchema
});
