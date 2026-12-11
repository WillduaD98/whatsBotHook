// Types del limitador de intentos (spec-48): el nombre de las reglas, lo que guarda cada contador, el resultado de
// contar, las entradas del middleware y el error 429 `DEMASIADOS_INTENTOS`. Solo types (§2).
import type { Request } from "express";
import type { RATE_LIMIT_RULES } from "../shared/limits.constants.js";
import type { PANEL_ACTIONS } from "../shared/rateLimit.constants.js";

/** Nombre de una regla (`LOGIN_IP`, `PANEL_WHATSAPP`…). Cada regla tiene sus propios contadores. */
export type RateLimitRuleName = keyof typeof RATE_LIMIT_RULES;

/** Contador de una llave dentro de su regla: cuántas van y cuándo empieza la ventana siguiente (ms). */
export type RateLimitBucket = {
  count: number;
  resetAt: number;
};

/** Entrada de `consumeRateLimit`: la regla, la llave (usuario, IP, cliente…) y el momento (ms). */
export type RateLimitConsumeInput = {
  rule: RateLimitRuleName;
  key: string;
  now: number;
};

/** El momento (ms) de una cuenta. */
export type RateLimitClockInput = Pick<RateLimitConsumeInput, "now">;

/** Entrada de `bucketsOf`: la regla cuyos contadores se piden. */
export type RateLimitRuleInput = Pick<RateLimitConsumeInput, "rule">;

/** Contadores vivos de una regla, por llave (en el orden en que vencen). */
export type RateLimitBuckets = Map<string, RateLimitBucket>;

/** Entrada de `pruneExpired`: los contadores de una regla y el momento (ms). */
export type RateLimitPruneInput = RateLimitClockInput & {
  buckets: RateLimitBuckets;
};

/** Entrada de `secondsUntil`: el contador y el momento (ms). */
export type RateLimitWaitInput = RateLimitBucket & RateLimitClockInput;

/**
 * Resultado de contar: pasa, o no pasa y cuántos segundos faltan para poder volver a intentar. `firstDenied` (spec-49):
 * es el primer rechazo de esa llave en su ventana (el que pasó justo el máximo); con él se avisa una sola vez.
 */
export type RateLimitOutcome = { allowed: true } | { allowed: false; retryAfterSeconds: number; firstDenied: boolean };

/** Entrada de `rateLimitBy`: la regla y de dónde sale la llave en la petición. */
export type RateLimitMiddlewareInput = {
  rule: RateLimitRuleName;
  keyOf: (req: Request) => string;
};

/** Acción del panel para la llave del doble clic (un nombre por botón). */
export type PanelActionName = (typeof PANEL_ACTIONS)[keyof typeof PANEL_ACTIONS];

/**
 * Entrada de `doubleClickLimit`: qué botón, qué parámetro de la ruta identifica al cliente y, si hace falta, qué campo
 * del body distingue dos acciones válidas seguidas (la etapa nueva en "Mover a…").
 */
export type DoubleClickKeyInput = {
  action: PanelActionName;
  param: string;
  bodyField?: string;
};

/** Entrada de `readBodyField`: el body crudo de la petición y el campo que se lee. */
export type RateLimitBodyFieldInput = {
  body: unknown;
  field: string;
};

/** Código de dominio del 429. */
export type TooManyAttemptsCode = "DEMASIADOS_INTENTOS";

/** Entrada de `TooManyAttemptsError`: la regla que rechazó (de ella sale el texto) y los segundos que faltan. */
export type TooManyAttemptsInput = {
  rule: RateLimitRuleName;
  retryAfterSeconds: number;
};
