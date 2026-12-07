// Textos que manda el bot cuando el cliente toca "¿Para qué sirve mi racha?" (plantilla del día −2): qué es la racha,
// qué desbloquea y lo que viene. Van en 3 mensajes separados para leerse fácil. Puro: sin BD ni HTTP.
import type { StreakExplanationInput } from "../types/piloto.types.js";

/** Mensaje 1: qué es la racha. */
const WHAT_IS_IT_TEXT =
  "🔥 *¿Qué es tu racha?*\n\n" +
  "Tu racha es un indicador interno del *buen historial crediticio* que estás generando con TandaYa 💪\n\n" +
  "📈 A mayor racha 🔥, mejor historial… y puedes acceder a *mejores opciones de crédito*.";

/** Mensaje 2: qué desbloquea. */
const WHAT_IT_UNLOCKS_TEXT =
  "🔓 *¿Qué desbloqueas?*\n\n" +
  "Si acumulas *3 créditos seguidos* con TandaYa con buenas rachas 🔥, desbloqueas *opciones de plazo* para tu crédito:\n" +
  "📆 el que mejor se adecúe a tu negocio.";

/** Inicio del mensaje 3: lo que viene. */
const WHATS_NEXT_TEXT = "🎁 Y muy pronto se desbloquearán *más beneficios* para tu racha 🔥";

/** Mensaje 3: lo que viene y el cierre con su racha actual; sin perfil del piloto (racha `null`) va sin esa línea. */
function buildWhatsNextText(input: StreakExplanationInput): string {
  const currentStreak = input.streak === null ? "" : `\n\nHoy llevas *${input.streak} pagos* en tiempo y forma.`;
  return `${WHATS_NEXT_TEXT}${currentStreak}\n¡Sigue así! 💪`;
}

/** Los 3 mensajes de la explicación de la racha, en el orden en que se mandan. */
export function buildStreakExplanation(input: StreakExplanationInput): string[] {
  return [WHAT_IS_IT_TEXT, WHAT_IT_UNLOCKS_TEXT, buildWhatsNextText(input)];
}
