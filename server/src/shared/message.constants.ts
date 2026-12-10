// Valores fijos de los mensajes del chat: los tipos que se guardan, los estatus de entrega de un mensaje saliente y su
// orden. Solo constantes; los types derivados viven en types/panelMessage.types.ts (§2, §4).

/**
 * Tipos de mensaje que se guardan en el historial (spec-39: antes solo dentro del schema). Un mensaje de Meta con otro
 * tipo ("reaction", "button", "contacts"…) no se guarda.
 */
export const MESSAGE_TYPES = ["text", "image", "location", "document", "audio", "video", "sticker", "template", "interactive", "unknown"] as const;

/** Estatus de entrega de un mensaje saliente, como los manda Meta (`statuses[].status`). */
export const MESSAGE_DELIVERY_STATUSES = ["sent", "delivered", "read", "failed"] as const;

/** Estatus que pone un error de entrega: no reemplaza a "leído" (el cliente ya lo vio). */
export const MESSAGE_FAILED_STATUS = "failed";

/** Estatus con que se guarda un saliente que Meta aceptó: el primero del avance normal. */
export const MESSAGE_SENT_STATUS = "sent";

/** Estatus "leído": el último del avance normal. */
export const MESSAGE_READ_STATUS = "read";

/** Avance normal de la entrega: un estatus solo se reemplaza por uno más adelantado (o si el actual es "failed"). */
export const MESSAGE_DELIVERY_RANK = { sent: 1, delivered: 2, read: 3 } as const;
