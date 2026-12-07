// Señales que se sacan del texto de un mensaje entrante (spec-02 Fase 2, inventario P8): candidatos para los
// atajos de menú y aceptación de privacidad, más las reglas de texto de la Fase 1c. Las señales de suscripción se
// eliminaron (spec-08). Funciones puras. La normalización y las regex viven en utils/ (spec-03b, CLAUDE.md §4).
import type { TextInput } from "../shared/text.types.js";
import type { CampaignKeyword, CampaignKeywordMatchInput } from "../types/campaign.types.js";
import type { IncomingTextSignals, ReadTextSignalsInput } from "../types/incomingMessage.types.js";
import { stripAccents, toCompactText, toExitCandidate } from "../utils/normalize.js";
import { isMenuExitWord, matchesReturnToMenu } from "../utils/textPatterns.js";

/** El texto (forma `exitCandidate`) es una orden de volver al menú (E17): `0` o "regresar (al) (menú|inicio)". */
export function isReturnToMenuCommand(input: TextInput): boolean {
  return input.text === "0" || matchesReturnToMenu(input);
}

/**
 * El texto crudo pide salir del flujo en curso al menú principal, con la misma regla que el resto del bot: las
 * palabras sueltas "menú" / "0" / "regresar" o una frase de volver al menú ("regresar al menú", E17).
 */
export function isLeaveFlowCommand(input: TextInput): boolean {
  return isMenuExitWord(input) || isReturnToMenuCommand({ text: toExitCandidate(input) });
}

/**
 * Palabra de campaña del mensaje (spec-03): compara el mensaje **completo** compactado contra el catálogo (solo
 * coincidencia exacta, para no secuestrar "quiero hablar con un asesor"). Devuelve la palabra tal como está en el
 * catálogo, o `null`. El catálogo entra por parámetro: son las palabras activas de BD (spec-06).
 */
export function matchCampaignKeyword(input: CampaignKeywordMatchInput): CampaignKeyword | null {
  const { compactText, catalog } = input;
  if (!compactText) return null;
  const match = catalog.find((keyword) => toCompactText({ text: keyword }) === compactText);
  return match ?? null;
}

/** Todas las señales del texto (P8) de un mensaje ya entendido; la palabra de campaña, contra el catálogo activo. */
export function readTextSignals(input: ReadTextSignalsInput): IncomingTextSignals {
  const { content, campaignCatalog } = input;
  const menuCandidate = stripAccents({ text: content.text });
  const menuCandidateCompact = toCompactText({ text: menuCandidate });
  return {
    menuCandidate,
    menuCandidateCompact,
    exitCandidate: toExitCandidate({ text: menuCandidate }),
    acceptedPrivacy: content.type === "interactive" && content.interactiveBtnId === "PV_ACEPTO",
    campaignKeyword: matchCampaignKeyword({ compactText: menuCandidateCompact, catalog: campaignCatalog })
  };
}
