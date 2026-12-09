// Valores fijos de los mensajes del chat: los estatus de entrega de un mensaje saliente y su orden. Solo constantes;
// los types derivados viven en types/panelMessage.types.ts (§2, §4).

/** Estatus de entrega de un mensaje saliente, como los manda Meta (`statuses[].status`). */
export const MESSAGE_DELIVERY_STATUSES = ["sent", "delivered", "read", "failed"] as const;

/** Estatus que pone un error de entrega: no reemplaza a "leído" (el cliente ya lo vio). */
export const MESSAGE_FAILED_STATUS = "failed";

/** Estatus "leído": el último del avance normal. */
export const MESSAGE_READ_STATUS = "read";

/** Avance normal de la entrega: un estatus solo se reemplaza por uno más adelantado (o si el actual es "failed"). */
export const MESSAGE_DELIVERY_RANK = { sent: 1, delivered: 2, read: 3 } as const;
