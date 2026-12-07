// Revisiones puras sobre el tipo de un mensaje entrante (sin BD ni envío), compartidas por los flujos que reciben
// archivos: cliente (comprobante), piloto (comprobante automático) y prospectos (comprobante de domicilio).
import type { MessageTypeInput } from "../shared/messageType.types.js";

/** Tipos de mensaje de Meta que traen un archivo que el bot acepta: foto o documento (PDF). */
const FILE_MESSAGE_TYPES: readonly string[] = ["image", "document"];

/** El mensaje es una foto o un documento (no dice si el archivo se pudo bajar: eso lo dice `mediaUrl`). */
export function isFileMessageType(input: MessageTypeInput): boolean {
  return FILE_MESSAGE_TYPES.includes(input.type);
}
