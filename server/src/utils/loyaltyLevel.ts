// Las únicas revisiones de nivel del cliente (spec-55 E1): "es un nivel" (entero desde `MIN_LOYALTY_LEVEL`, sin tope de
// negocio; la usan los modelos del perfil y del catálogo) y "es un nivel que captura una persona" (además hasta 24; la
// usan la columna "nivel" del CSV y la ruta del catálogo).
import { MAX_LOYALTY_LEVEL_NUMBER } from "../shared/limits.constants.js";
import { MIN_LOYALTY_LEVEL } from "../shared/loyaltyLevel.constants.js";
import type { LoyaltyLevelNumberInput } from "../types/loyaltyLevel.types.js";

/** Si el número es un nivel válido: entero y desde `MIN_LOYALTY_LEVEL` (1). */
export function isLoyaltyLevelNumber(input: LoyaltyLevelNumberInput): boolean {
  return Number.isInteger(input.value) && input.value >= MIN_LOYALTY_LEVEL;
}

/**
 * Si es un nivel que puede capturar una persona (columna "nivel" del CSV y alta en el catálogo): un nivel válido y
 * hasta `MAX_LOYALTY_LEVEL_NUMBER` (24, WD). El nivel que sube el sistema no usa este tope.
 */
export function isCapturedLoyaltyLevel(input: LoyaltyLevelNumberInput): boolean {
  return isLoyaltyLevelNumber(input) && input.value <= MAX_LOYALTY_LEVEL_NUMBER;
}
