// Valores fijos de los eventos del Embudo a Meta (spec-17): los estados de la bandeja de salida, el evento de C1 y los
// valores del canal de WhatsApp que pide la API de conversiones de Meta.

/** Estados de un evento en la bandeja de salida: por mandar, mandado, falló sin reintento, o vencido (más de 7 días). */
export const META_EVENT_STATUSES = ["PENDING", "SENT", "FAILED", "EXPIRED"] as const;

/** Estado de un evento por mandar: con el que se encola y el único que el worker reclama. */
export const META_EVENT_PENDING_STATUS = "PENDING" satisfies (typeof META_EVENT_STATUSES)[number];

/** Evento de "solicitud completa" (spec-17 C1). */
export const META_LEAD_SUBMITTED_EVENT = "LeadSubmitted";

/** `action_source` de los eventos que vienen de una conversación de mensajería. */
export const META_ACTION_SOURCE = "business_messaging";

/** `messaging_channel` del canal de WhatsApp. */
export const META_MESSAGING_CHANNEL = "whatsapp";

/** Origen de la Graph API de Meta, el único host al que salen los eventos (§24, salida permitida). */
export const META_GRAPH_BASE_URL = "https://graph.facebook.com";
