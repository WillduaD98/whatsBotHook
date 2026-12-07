// Comparación de secretos en tiempo constante (spec-06 E1b): tokens y firmas no se comparan con `===`, que se
// detiene en el primer carácter distinto y deja adivinar el secreto midiendo tiempos. La comparten la firma HMAC
// del webhook y la verificación del GET de Meta.
import crypto from "crypto";
import type { SecretCompareInput } from "../shared/secretCompare.types.js";
import type { TextInput } from "../shared/text.types.js";

/** Huella SHA-256 de un texto: siempre 32 bytes, sea cual sea su largo. */
function sha256Digest(input: TextInput): Buffer {
  return crypto.createHash("sha256").update(input.text, "utf8").digest();
}

/**
 * `true` si los dos textos son iguales, comparados en tiempo constante. Se comparan sus huellas SHA-256 (mismo
 * largo siempre), así que textos de largo distinto dan `false` sin lanzar y sin revelar el largo por el tiempo.
 */
export function timingSafeEqualText(input: SecretCompareInput): boolean {
  const received = sha256Digest({ text: input.received });
  const expected = sha256Digest({ text: input.expected });
  return crypto.timingSafeEqual(received, expected);
}
