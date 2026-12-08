// Entrada de las revisiones sobre el tipo de un mensaje entrante que comparten varios flujos (cliente, piloto y
// prospectos). Solo types (§2).
import type { IncomingContent } from "./whatsapp.types.js";

/** Entrada de `isFileMessageType`: el `type` de Meta del mensaje entrante. */
export type MessageTypeInput = {
  type: IncomingContent["type"];
};
