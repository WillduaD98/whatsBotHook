// Armado puro de lo que se manda a la IA que elige un destino (spec-23): las instrucciones fijas con la lista de
// destinos (siempre iguales) y el mensaje del cliente, con los dígitos largos tapados y recortado (minimización, §18).
import { AI_ROUTE_GUIDE, AI_ROUTER_INSTRUCTIONS } from "../shared/aiRouter.constants.js";
import { AI_ROUTES } from "../shared/aiRoutes.constants.js";
import { AI_ROUTER_MAX_TEXT_LENGTH } from "../shared/limits.constants.js";
import type { AiRouteLineInput, AiRouterUserTextInput } from "../types/aiRouter.types.js";
import { maskLongDigitRuns, truncateText } from "../utils/normalize.js";

/** Una línea de la lista: `- DESTINO: descripción. Ejemplos: "a", "b"`. */
function routeLine(input: AiRouteLineInput): string {
  const { route } = input;
  const guide = AI_ROUTE_GUIDE[route];
  const examples = guide.examples.map((example) => `"${example}"`).join(", ");
  return `- ${route}: ${guide.description}. Ejemplos: ${examples}`;
}

/** Instrucciones y lista de destinos; no cambian entre mensajes (el prefijo es estable). */
export function buildAiRouterSystemPrompt(): string {
  return `${AI_ROUTER_INSTRUCTIONS}\n\nDestinos:\n${AI_ROUTES.map((route) => routeLine({ route })).join("\n")}`;
}

/** El mensaje del cliente para la IA: primero se tapan los dígitos largos y después se recorta. */
export function buildAiRouterUserText(input: AiRouterUserTextInput): string {
  return truncateText({ text: maskLongDigitRuns({ text: input.text }), maxLength: AI_ROUTER_MAX_TEXT_LENGTH });
}
