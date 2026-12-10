// Revisiones puras sobre el tipo de un mensaje entrante (sin BD ni envío): si el historial guarda ese tipo (spec-39) y
// si trae un archivo, compartido por los flujos que los reciben: cliente (comprobante), piloto (comprobante
// automático) y prospectos (comprobante de domicilio).
import { MESSAGE_TYPES } from "../shared/message.constants.js";
import type { MessageTypeInput } from "../types/messageType.types.js";
import type { MessageType } from "../types/panelMessage.types.js";

/**
 * El `type` crudo de Meta es uno de los que guarda el historial (`MESSAGE_TYPES`, frontera del webhook). Revisa contra
 * todos los valores; uno fuera de la lista ("reaction", "button"…) no se guarda (spec-39).
 */
export function isMessageType(value: unknown): value is MessageType {
  return MESSAGE_TYPES.some((type) => type === value);
}

/** Tipos de mensaje de Meta que traen un archivo que el bot acepta: foto o documento (PDF). */
const FILE_MESSAGE_TYPES: readonly string[] = ["image", "document"];

/** El mensaje es una foto o un documento (no dice si el archivo se pudo bajar: eso lo dice `mediaUrl`). */
export function isFileMessageType(input: MessageTypeInput): boolean {
  return FILE_MESSAGE_TYPES.includes(input.type);
}
