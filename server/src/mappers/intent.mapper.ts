// Detección de la intención de un texto libre (spec-14 A4a): una tabla de reglas que se prueba en orden sobre el texto
// normalizado; gana la primera que coincide y, si ninguna, `UNKNOWN`. Movida de router.service.detectIntent con el
// mismo orden y los mismos patrones, salvo la regla de humano, que salió: "atención personalizada" la detecta solo
// `isAttentionRequest`, en el grupo de atención de la escalera (un solo detector, §6). Puro.
import type { TextInput } from "../shared/text.types.js";
import type { Intent, IntentRule } from "../types/intent.types.js";
import {
  AMOUNTS_PATTERNS,
  APPLY_PATTERNS,
  BRANCH_PATTERNS,
  EXPLANATION_PATTERNS,
  GREETING_PATTERNS,
  matchesAnyPattern,
  PAYMENTS_PATTERNS,
  REQUIREMENTS_PATTERNS,
  SCHEDULE_PATTERNS,
  THANKS_PATTERNS,
  TRUST_PATTERNS,
  WANTS_CREDIT_PATTERNS
} from "../utils/intentPatterns.js";
import { normalizeText } from "../utils/normalize.js";

/** Reglas en el orden en que se prueban: la primera que coincide decide. */
const INTENT_RULES: readonly IntentRule[] = [
  { intent: "SALUDO", patterns: GREETING_PATTERNS },
  { intent: "GRACIAS", patterns: THANKS_PATTERNS },
  { intent: "MONTOS_PLAZOS", patterns: AMOUNTS_PATTERNS },
  { intent: "PAGOS", patterns: PAYMENTS_PATTERNS },
  { intent: "REQUISITOS", patterns: REQUIREMENTS_PATTERNS },
  { intent: "QUIERO_CREDITO", patterns: WANTS_CREDIT_PATTERNS },
  { intent: "EXPLICACION", patterns: EXPLANATION_PATTERNS },
  { intent: "HORARIOS", patterns: SCHEDULE_PATTERNS },
  { intent: "SUCURSAL", patterns: BRANCH_PATTERNS },
  { intent: "CONFIANZA", patterns: TRUST_PATTERNS },
  { intent: "SOLICITUD", patterns: APPLY_PATTERNS }
];

/** La intención del texto: la de la primera regla que coincide con el texto normalizado, o `UNKNOWN`. */
export function detectIntent(input: TextInput): Intent {
  const text = normalizeText(input.text);
  return INTENT_RULES.find((rule) => matchesAnyPattern({ text, patterns: rule.patterns }))?.intent ?? "UNKNOWN";
}
