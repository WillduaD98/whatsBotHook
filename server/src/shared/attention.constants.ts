// Valores fijos de la solicitud de atención personalizada (spec-14 A4a): los estados por los que pasa, el stage
// mientras el bot pregunta y los ids de sus botones (contrato con Meta y con lo guardado). Sin imports a propósito: lo
// usa el modelo Conversation. Los textos y botones que se mandan viven en shared/attentionMessages.constants.ts.

/**
 * Estados de la solicitud, en orden: el bot pregunta el nombre (se salta si ya lo tenemos), luego el motivo; la persona
 * escribe su motivo (puede mandar varios mensajes) y, al apretar "Es todo", queda en espera de que la atienda el equipo.
 */
export const ATTENTION_STATUSES = ["ASKING_NAME", "ASKING_REASON", "WRITING", "QUEUED"] as const;

/**
 * Stage de la conversación mientras el bot pregunta el nombre y el motivo. Desde el primer mensaje del motivo la
 * conversación pasa a `ASESOR_STAGE` (aparece en el panel y el bot se calla).
 */
export const ATTENTION_STAGE = "ATENCION";

/** `lastIntent` con que se guarda la conversación al pedir atención personalizada. */
export const ATTENTION_INTENT = "ATENCION";

/** Id del botón "Atención personal" (3.er "no entendí" y después de cada respuesta de "Tengo dudas"). */
export const ATTENTION_MENU_BUTTON_ID = "ATTENTION_MENU";

/** Id del botón "Es todo ✅" con que la persona termina de escribir su motivo. */
export const ATTENTION_DONE_BUTTON_ID = "ATTENTION_DONE";

/** Separador entre las partes de un motivo escrito en varios mensajes. */
export const ATTENTION_REASON_SEPARATOR = "\n";
