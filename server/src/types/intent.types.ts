// Types de la detección de intención del texto libre (spec-14 A4a): la intención, la regla de la tabla y las entradas
// de `buildReply` y de la revisión de patrones (`detectIntent` recibe el `TextInput` compartido). Solo types (§2); la
// lista vive en shared/intent.constants.ts y las regex en utils/intentPatterns.ts.
import type { INTENTS } from "../shared/intent.constants.js";

/** Una intención del texto libre. */
export type Intent = (typeof INTENTS)[number];

/** Una regla de la tabla de `detectIntent`: la intención y los patrones que la delatan (basta uno). */
export type IntentRule = {
  intent: Intent;
  patterns: readonly RegExp[];
};

/** Entrada de `buildReply`: la intención ya decidida. */
export type BuildReplyInput = {
  intent: Intent;
};

/** Entrada de `matchesAnyPattern`: el texto ya normalizado y los patrones contra los que se prueba. */
export type PatternsMatchInput = {
  text: string;
  patterns: readonly RegExp[];
};
