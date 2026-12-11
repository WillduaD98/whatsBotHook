// Tope de 3 plantillas por cliente cada hora (spec-48: solo plantillas, las que cuestan en Meta) donde el WhatsApp se
// conoce hasta leer el crédito: el recordatorio de la Cartera. Los avisos automáticos salen como texto y no cuentan.
// Se cuenta el intento, antes de mandar, y se deja el evento de seguridad sin teléfono (§22).
import { TooManyAttemptsError } from "../errors/RateLimitErrores.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { consumeClientTemplate } from "../utils/rateLimiter.js";

const log = createLogger("rate-limit");

/** Cuenta la plantilla para ese cliente; si ya tiene 3 en la hora, 429 con su texto y los segundos que faltan. */
export function requireClientTemplate(input: WaIdInput): void {
  const outcome = consumeClientTemplate(input);
  if (outcome.allowed) return;
  log.warn("Tope de intentos alcanzado", { rule: "CLIENT_TEMPLATES" });
  throw new TooManyAttemptsError({ rule: "CLIENT_TEMPLATES", retryAfterSeconds: outcome.retryAfterSeconds });
}
