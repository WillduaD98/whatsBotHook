// Error del limitador de intentos (spec-48): alguien llegó a un tope (login, botones del panel, plantillas por
// cliente). Sale 429 con el código `DEMASIADOS_INTENTOS`, el texto ya armado según la regla que lo rechazó y los
// segundos que faltan; el errorHandler central lo convierte en la respuesta (con el header Retry-After).
import type { TooManyAttemptsCode, TooManyAttemptsInput } from "../types/rateLimit.types.js";
import { DomainError } from "./DomainError.js";

/** Código de dominio con que el panel reconoce el tope. */
const TOO_MANY_ATTEMPTS_CODE: TooManyAttemptsCode = "DEMASIADOS_INTENTOS";

/** Segundos de un minuto, para dar la espera de las plantillas en minutos. */
const SECONDS_PER_MINUTE = 60;

/**
 * El texto del tope: el de las 3 plantillas por cliente cada hora, en minutos redondeados hacia arriba (la espera puede
 * ser de casi una hora; texto pendiente de WD), o el de los demás topes, en segundos (aprobado por WD).
 */
function tooManyAttemptsMessage(input: TooManyAttemptsInput): string {
  const { rule, retryAfterSeconds } = input;
  if (rule !== "CLIENT_TEMPLATES") return `Vas muy rápido. Espera ${retryAfterSeconds} segundos y vuelve a intentar.`;
  const minutes = Math.ceil(retryAfterSeconds / SECONDS_PER_MINUTE);
  return `Ya se le mandaron 3 plantillas a este cliente en la última hora. Podrás mandar otra en ${minutes} minutos.`;
}

/** Se llegó a un tope: hay que esperar `retryAfterSeconds` para volver a intentar. */
export class TooManyAttemptsError extends DomainError {
  /** Segundos que faltan para que la regla que lo rechazó deje pasar otra vez. */
  readonly retryAfterSeconds: number;

  constructor(input: TooManyAttemptsInput) {
    super({ message: tooManyAttemptsMessage(input), status: 429, code: TOO_MANY_ATTEMPTS_CODE });
    this.retryAfterSeconds = input.retryAfterSeconds;
  }
}
