// Tope de 3 plantillas por cliente cada hora (spec-48: solo plantillas, las que cuestan en Meta) donde el WhatsApp se
// conoce hasta leer el crédito: el recordatorio de la Cartera. Los avisos automáticos de texto no cuentan; los
// recordatorios automáticos de pago sí (spec-50 E3, los cuenta su barrido). Se cuenta el intento, antes de mandar, y
// se deja el evento de seguridad sin teléfono (§22).
import { TooManyAttemptsError } from "../errors/RateLimitErrores.js";
import type { RateLimitOutcome } from "../types/rateLimit.types.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { consumeClientTemplate } from "../utils/rateLimiter.js";

const log = createLogger("rate-limit");

/**
 * Cuenta la plantilla para ese cliente y dice cómo quedó; si ya tiene 3 en la hora, deja el evento de seguridad. Lo
 * usa el barrido de recordatorios de pago (spec-50 E3), que con el tope deja el turno pendiente en vez de fallar.
 */
export function consumeClientTemplateOrLog(input: WaIdInput): RateLimitOutcome {
  const outcome = consumeClientTemplate(input);
  if (!outcome.allowed) log.warn("Tope de intentos alcanzado", { rule: "CLIENT_TEMPLATES" });
  return outcome;
}

/** Cuenta la plantilla para ese cliente; si ya tiene 3 en la hora, 429 con su texto y los segundos que faltan. */
export function requireClientTemplate(input: WaIdInput): void {
  const outcome = consumeClientTemplateOrLog(input);
  if (outcome.allowed) return;
  throw new TooManyAttemptsError({ rule: "CLIENT_TEMPLATES", retryAfterSeconds: outcome.retryAfterSeconds });
}
