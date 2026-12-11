// La IA que elige a dónde mandar un mensaje de texto que las reglas no entendieron (spec-23). Solo decide si se
// consulta (encendida y dentro del tope por número) y devuelve un destino; nunca escribe al cliente. Apagada, en el
// tope o con cualquier falla → NO_SE, y el bot responde el "no te entendí" de siempre. Los logs llevan el destino o
// el motivo y los ms, nunca el texto ni el waId (§18/§22).
import { env } from "../config/env.js";
import { buildAiRouterUserText } from "../mappers/aiRouterPrompt.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { AI_ROUTER_MAX_CALLS_PER_HOUR, AI_ROUTER_RATE_WINDOW_MS } from "../shared/limits.constants.js";
import type { AiRoute, AiRouterCallInput, AiRouterCallsLean, IntentClassifierPort, RouteUnknownTextInput } from "../types/aiRouter.types.js";
import { createLogger } from "../utils/logger.js";
import { normalizeTo } from "../utils/normalize.js";
import { createAnthropicIntentClassifier } from "./anthropicIntentClassifier.js";
import { buildAiRouterCallUpdate } from "./aiRouterLimitPipeline.js";

const log = createLogger("ai-router");

/** El clasificador, solo si la llave está puesta; sin ella la IA queda apagada. */
const classifier: IntentClassifierPort | null = env.aiRouter ? createAnthropicIntentClassifier(env.aiRouter) : null;

/** Dice una vez al arrancar si la IA está encendida (nunca el valor de la llave). */
export function logAiRouterStatus(): void {
  log.info(classifier ? "IA para entender mensajes activada" : "IA para entender mensajes desactivada");
}

/**
 * Toma un lugar del tope de la IA del número, en una sola escritura atómica (sobrevive reinicios). `false` si ya
 * llegó al tope de la ventana o no hay conversación.
 */
async function takeAiRouterCall(input: AiRouterCallInput): Promise<boolean> {
  const update = buildAiRouterCallUpdate({ now: new Date(), windowMs: AI_ROUTER_RATE_WINDOW_MS, maxCalls: AI_ROUTER_MAX_CALLS_PER_HOUR });
  const updated = await Conversation.findOneAndUpdate({ waId: normalizeTo({ waId: input.waId }) }, update, {
    updatePipeline: true,
    returnDocument: "after",
    projection: { aiRouterCalls: 1 },
    // Contador técnico: no mueve `updatedAt` (mismo criterio que la cola de atención, A5a).
    timestamps: false
  }).lean<AiRouterCallsLean>();
  return updated !== null && updated.aiRouterCalls <= AI_ROUTER_MAX_CALLS_PER_HOUR;
}

/** El destino que elige la IA para el texto; NO_SE si está apagada, en el tope o falla. */
export async function routeUnknownText(input: RouteUnknownTextInput): Promise<AiRoute> {
  if (!classifier) return "NO_SE";
  if (!(await takeAiRouterCall({ waId: input.waId }))) {
    log.info("IA en el tope de consultas del número");
    return "NO_SE";
  }
  const startedAt = Date.now();
  const outcome = await classifier.classify({ text: buildAiRouterUserText({ text: input.text }) });
  const ms = Date.now() - startedAt;
  if (outcome.kind === "FAILED") {
    log.info("IA sin destino", { reason: outcome.reason, ms });
    return "NO_SE";
  }
  log.info("IA eligió destino", { route: outcome.route, ms });
  return outcome.route;
}
