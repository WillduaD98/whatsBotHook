// Type del estado de la solicitud de atención personalizada (spec-14 A4a). Vive en shared/ porque lo usan dos dominios:
// la foto de la conversación de la escalera (incomingMessage) y el flujo de atención. Solo types (§2).
import type { ATTENTION_STATUSES } from "./attention.constants.js";

/** Estado de una solicitud de atención personalizada (`Conversation.attention.status`). */
export type AttentionStatus = (typeof ATTENTION_STATUSES)[number];
