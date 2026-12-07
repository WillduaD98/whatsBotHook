// Cómo queda en el historial del chat un mensaje con botones o una lista (puro, sin envío): el texto que ve el panel.
// Es la única forma de ese texto: la usan los envíos de flows/_shared, por donde pasan todos los botones y listas.
import type { InteractiveTextInput } from "../types/incomingMessage.types.js";

/** El cuerpo del mensaje más "Opciones: a | b | c" con el título de cada botón u opción, en orden. */
export function toInteractiveHistoryText(input: InteractiveTextInput): string {
  const titles = input.buttons.map((button) => button.title).join(" | ");
  return `${input.body}\n\nOpciones: ${titles}`;
}
