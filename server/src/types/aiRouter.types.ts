// Types de la IA que elige el destino de un mensaje que las reglas no entendieron (spec-23): los destinos, el
// contrato del clasificador (port, intercambiable de proveedor) y sus entradas y resultados. Solo types (§2).
import type { Types } from "mongoose";
import type { AI_INFO_ROUTES, AI_ROUTES } from "../shared/aiRoutes.constants.js";
import type { IncomingMessageContext, StepOutcome } from "./incomingMessage.types.js";
import type { PilotoPaymentButton } from "./piloto.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Un destino que la IA puede elegir. */
export type AiRoute = (typeof AI_ROUTES)[number];

/** Un destino que solo contesta con el texto informativo de una intención. */
export type AiInfoRoute = (typeof AI_INFO_ROUTES)[number];

/** Lo que la IA lee de un destino: qué significa y ejemplos. */
export type AiRouteGuide = {
  description: string;
  examples: readonly string[];
};

/** Entrada de la clasificación: el mensaje ya tapado y recortado (sin nombre, teléfono ni historial). */
export type ClassifyTextInput = {
  text: string;
};

/** Por qué no se obtuvo un destino: todos terminan en NO_SE. */
export type AiClassifyFailure = "TIMEOUT" | "API_ERROR" | "REFUSAL" | "MAX_TOKENS" | "INVALID_OUTPUT";

/** Resultado de la clasificación (§9a): el destino elegido, o por qué no hubo. */
export type AiClassifyOutcome = { kind: "ROUTED"; route: AiRoute } | { kind: "FAILED"; reason: AiClassifyFailure };

/**
 * Lo que el adaptador lee de la respuesta del proveedor: por qué paró y la salida estructurada tal como la dio el SDK
 * (dato de frontera, §17): se valida de inmediato con `aiRouteSchema`.
 */
export type AnthropicRouteMessage = {
  stop_reason: string | null;
  parsedOutput: unknown;
};

/** Entrada de la lectura de la respuesta del proveedor. */
export type AnthropicRouteMessageInput = {
  message: AnthropicRouteMessage;
};

/** Entrada de la conversión de un error del proveedor en `FAILED`: el error tal como se atrapó. */
export type AiClassifyErrorInput = {
  error: unknown;
};

/** Contrato del clasificador (§16): cambiar de proveedor es escribir otro adaptador que lo cumpla. */
export type IntentClassifierPort = {
  classify(input: ClassifyTextInput): Promise<AiClassifyOutcome>;
};

/** Configuración de la IA: solo existe si la llave está puesta (si no, la IA queda apagada). */
export type AiRouterConfig = {
  apiKey: string;
};

/** Entrada de `routeUnknownText`: el número (para el tope) y el texto tal como llegó. */
export type RouteUnknownTextInput = {
  waId: WaId;
  text: string;
};

/** Entrada de una línea de la lista de destinos del prompt. */
export type AiRouteLineInput = {
  route: AiRoute;
};

/** Entrada del armado del mensaje para la IA: el texto tal como llegó. */
export type AiRouterUserTextInput = {
  text: string;
};

/** Entrada de la consulta que toma un lugar del tope de la IA. */
export type AiRouterCallInput = {
  waId: WaId;
};

/** Entrada de la actualización atómica del tope: el momento, la ventana y el tope. */
export type AiRouterCallUpdateInput = {
  now: Date;
  windowMs: number;
  maxCalls: number;
};

/** Lo que devuelve la actualización del tope: las consultas de la ventana después de sumar. */
export type AiRouterCallsLean = {
  _id: Types.ObjectId;
  aiRouterCalls: number;
};

/** Entrada de la acción de un destino de pago: el botón de pago del piloto al que equivale. */
export type PaymentRouteActionInput = {
  button: PilotoPaymentButton;
};

/** Entrada de la acción de un destino informativo. */
export type InfoRouteActionInput = {
  route: AiInfoRoute;
};

/** Lo que hace el bot con un destino: una función del paso de intenciones sobre el mensaje. */
export type AiRouteAction = (context: IncomingMessageContext) => Promise<StepOutcome>;
