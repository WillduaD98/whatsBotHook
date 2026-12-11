// Contadores del limitador de intentos (spec-48), en memoria: se reinician al reiniciar el servidor (WD lo supo al
// aprobar). Cada regla tiene su propio mapa y su propio tope de llaves (`maxKeys`), así dos reglas nunca comparten
// contador ni lugar: el tráfico sin sesión del login no puede dejar sin lugar a las reglas del panel. Revisar y sumar
// pasa en la misma llamada sincrónica, sin `await` de por medio: dos clics al mismo tiempo no pueden pasar los dos.
import { RATE_LIMIT_RULES } from "../shared/limits.constants.js";
import type {
  RateLimitBuckets,
  RateLimitConsumeInput,
  RateLimitOutcome,
  RateLimitPruneInput,
  RateLimitRuleInput,
  RateLimitRuleName,
  RateLimitWaitInput
} from "../types/rateLimit.types.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { normalizeTo } from "./normalize.js";

/** Los contadores vivos de cada regla, por llave. */
const bucketsByRule = new Map<RateLimitRuleName, RateLimitBuckets>();

/** Pasa. */
const ALLOWED: RateLimitOutcome = { allowed: true };

/** Milisegundos a segundos, hacia arriba y al menos 1 (lo que ve quien espera). */
function secondsUntil(input: RateLimitWaitInput): number {
  return Math.max(1, Math.ceil((input.resetAt - input.now) / 1000));
}

/** El mapa de contadores de la regla (se crea la primera vez). */
function bucketsOf(input: RateLimitRuleInput): RateLimitBuckets {
  const existing = bucketsByRule.get(input.rule);
  if (existing) return existing;
  const created: RateLimitBuckets = new Map();
  bucketsByRule.set(input.rule, created);
  return created;
}

/**
 * Quita los contadores vencidos del frente. En una regla la ventana es fija y un contador nuevo (o renovado) entra al
 * final, así que el mapa queda en orden de vencimiento: el primero que no ha vencido corta la vuelta (sin recorrer
 * todo el mapa en cada petición).
 */
function pruneExpired(input: RateLimitPruneInput): void {
  for (const [key, bucket] of input.buckets) {
    if (input.now < bucket.resetAt) return;
    input.buckets.delete(key);
  }
}

/**
 * Cuenta un intento de esa llave en esa regla, de una vez. El primero de la ventana la abre; pasado el máximo, no pasa
 * y dice cuánto falta para que se abra la siguiente. Si la regla ya tiene `maxKeys` llaves vivas, una llave nueva de
 * esa regla no pasa (una ventana entera de espera): el mapa no crece sin fin y las demás reglas no se enteran.
 * `firstDenied` es `true` solo en el intento que pasa justo el máximo (spec-49: el aviso del bot sale una vez); el
 * rechazo por regla llena no lo es (esa llave no tiene contador).
 */
export function consumeRateLimit(input: RateLimitConsumeInput): RateLimitOutcome {
  const { windowMs, max, maxKeys } = RATE_LIMIT_RULES[input.rule];
  const buckets = bucketsOf(input);
  pruneExpired({ buckets, now: input.now });
  const bucket = buckets.get(input.key);
  if (!bucket) {
    if (buckets.size >= maxKeys) return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000), firstDenied: false };
    buckets.set(input.key, { count: 1, resetAt: input.now + windowMs });
    return ALLOWED;
  }
  bucket.count += 1;
  if (bucket.count <= max) return ALLOWED;
  return { allowed: false, retryAfterSeconds: secondsUntil({ ...bucket, now: input.now }), firstDenied: bucket.count === max + 1 };
}

/** Llave de las plantillas de un cliente: su WhatsApp normalizado (el 52 y el 521 cuentan juntos). */
export function clientTemplateKey(input: WaIdInput): string {
  return normalizeTo(input);
}

/**
 * Cuenta una plantilla para ese cliente (3 por hora entre todos los usuarios del panel, spec-48; los avisos de texto
 * no cuentan). Se cuenta el intento, antes de mandar. Lo usan los servicios que conocen el WhatsApp hasta leer el
 * crédito.
 */
export function consumeClientTemplate(input: WaIdInput): RateLimitOutcome {
  return consumeRateLimit({ rule: "CLIENT_TEMPLATES", key: clientTemplateKey(input), now: Date.now() });
}

/**
 * Cuenta un mensaje entrante de ese número para el bot (spec-49: 20 por minuto, el 52 y el 521 juntos). Se cuenta una
 * vez por mensaje, al empezar a procesarlo; los estados de entrega y los archivos no cuentan aparte.
 */
export function consumeBotInbound(input: WaIdInput): RateLimitOutcome {
  return consumeRateLimit({ rule: "BOT_INBOUND", key: normalizeTo(input), now: Date.now() });
}
