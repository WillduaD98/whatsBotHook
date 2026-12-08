// Adaptador de Anthropic para el clasificador de destinos (spec-23, §16/§19): cumple `IntentClassifierPort` con
// Claude Haiku 5.5, salida estructurada validada con Zod (§17), timeout de 5 s y sin reintentos. Es el único archivo
// que importa @anthropic-ai/sdk (regla de dependency-cruiser). Cualquier error o respuesta que no sea un destino
// válido vuelve como `FAILED` (el llamador lo trata como NO_SE); nunca lanza.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { buildAiRouterSystemPrompt } from "../mappers/aiRouterPrompt.mapper.js";
import { aiRouteSchema } from "../schemas/aiRoute.schema.js";
import { AI_ROUTER_MODEL } from "../shared/aiRouter.constants.js";
import { AI_ROUTER_MAX_OUTPUT_TOKENS, AI_ROUTER_TIMEOUT_MS } from "../shared/limits.constants.js";
import type {
  AiClassifyErrorInput,
  AiClassifyOutcome,
  AiRouterConfig,
  AnthropicRouteMessageInput,
  IntentClassifierPort
} from "../types/aiRouter.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("ai-router");

/** Las instrucciones con la lista de destinos: se arman una vez (son fijas). */
const SYSTEM_PROMPT = buildAiRouterSystemPrompt();

/** Lo que salió de la llamada a Claude, ya leído: un rechazo, el tope de tokens o una salida que no valida dan `FAILED`. */
function readRouteMessage(input: AnthropicRouteMessageInput): AiClassifyOutcome {
  const { message } = input;
  if (message.stop_reason === "refusal") return { kind: "FAILED", reason: "REFUSAL" };
  if (message.stop_reason === "max_tokens") return { kind: "FAILED", reason: "MAX_TOKENS" };
  // Defensa propia (§17): lo que dio el SDK se vuelve a validar con el schema; null o fuera de la lista no pasa.
  const parsed = aiRouteSchema.safeParse(message.parsedOutput);
  if (!parsed.success) return { kind: "FAILED", reason: "INVALID_OUTPUT" };
  return { kind: "ROUTED", route: parsed.data.route };
}

/**
 * Falla del proveedor (timeout, red, 4xx/5xx o salida que no parsea) → `FAILED`, y el llamador responde "no te
 * entendí" (spec-23, decisión 6). Se loguea sin el texto del cliente.
 */
function failedFromError(input: AiClassifyErrorInput): AiClassifyOutcome {
  const reason = input.error instanceof Anthropic.APIConnectionTimeoutError ? "TIMEOUT" : "API_ERROR";
  log.warn("La IA no respondió un destino", { reason, error: toSafeErrorFields(input.error) });
  return { kind: "FAILED", reason };
}

/** El clasificador de Anthropic, con la llave de la configuración, timeout de 5 s, sin reintentos ni OpenTelemetry. */
export function createAnthropicIntentClassifier(input: AiRouterConfig): IntentClassifierPort {
  const client = new Anthropic({ apiKey: input.apiKey, timeout: AI_ROUTER_TIMEOUT_MS, maxRetries: 0, openTelemetry: false });
  return {
    async classify(classifyInput) {
      try {
        const message = await client.messages.parse({
          model: AI_ROUTER_MODEL,
          max_tokens: AI_ROUTER_MAX_OUTPUT_TOKENS,
          thinking: { type: "disabled" },
          output_config: { effort: "low", format: zodOutputFormat(aiRouteSchema) },
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: classifyInput.text }]
        });
        return readRouteMessage({ message: { stop_reason: message.stop_reason, parsedOutput: message.parsed_output } });
      } catch (error) {
        return failedFromError({ error });
      }
    }
  };
}
