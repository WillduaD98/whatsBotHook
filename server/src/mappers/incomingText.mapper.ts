// Señales que se sacan del texto de un mensaje entrante (spec-02 Fase 2, inventario P8): candidatos para los
// atajos de menú y la llave de campaña, más las reglas de texto de la Fase 1c. Las señales de suscripción (spec-08) y
// la de aceptación de privacidad vieja (spec-13) se eliminaron. También dice si una frase de campaña nueva la atendería antes otra regla de la escalera
// (spec-13). Funciones puras. La normalización y las regex viven en utils/ (spec-03b, CLAUDE.md §4).
import { SOLO_TEXT_IGNORED_MAX_LENGTH } from "../shared/limits.constants.js";
import { RESUME_KEYWORD, RETURN_TO_MENU_SHORTCUT } from "../shared/navigation.constants.js";
import type { TextInput } from "../shared/text.types.js";
import type { CampaignKeyword, CampaignKeywordMatchInput } from "../types/campaign.types.js";
import type { IncomingTextForms, IncomingTextSignals, ReadTextSignalsInput } from "../types/incomingMessage.types.js";
import { stripAccents, toCompactText, toExitCandidate } from "../utils/normalize.js";
import { isClienteText, isMenuExitWord, isUnsignedInteger, matchesReturnToMenu, startsWithSoloWord } from "../utils/textPatterns.js";
import { renewalEntryFromMessage } from "./pilotoBoton.mapper.js";

/** El texto (forma `exitCandidate`) es una orden de volver al menú (E17): `0` o "regresar (al) (menú|inicio)". */
export function isReturnToMenuCommand(input: TextInput): boolean {
  return input.text === RETURN_TO_MENU_SHORTCUT || matchesReturnToMenu(input);
}

/**
 * El texto crudo pide salir del flujo en curso al menú principal, con la misma regla que el resto del bot: las
 * palabras sueltas "menú" / "0" / "regresar" o una frase de volver al menú ("regresar al menú", E17).
 */
export function isLeaveFlowCommand(input: TextInput): boolean {
  return isMenuExitWord(input) || isReturnToMenuCommand({ text: toExitCandidate(input) });
}

/**
 * El texto (forma `exitCandidate`) pide retomar (E16): contiene "retomar" en cualquier parte, aun entre palabras, porque
 * la forma compactada ya no tiene espacios.
 */
export function isResumeCommand(input: TextInput): boolean {
  return input.text.includes(RESUME_KEYWORD);
}

/**
 * El texto (forma `menuCandidate`) empieza con la palabra "solo" y es más largo que "solo" sola (E26: se le pide usar
 * los botones del menú).
 */
export function isSoloPrefixText(input: TextInput): boolean {
  return startsWithSoloWord(input) && input.text.length > SOLO_TEXT_IGNORED_MAX_LENGTH;
}

/** Las formas normalizadas del texto crudo con que la escalera lo compara (`menuCandidate`, compacto y de salida). */
export function toTextForms(input: TextInput): IncomingTextForms {
  const menuCandidate = stripAccents(input);
  return {
    menuCandidate,
    menuCandidateCompact: toCompactText({ text: menuCandidate }),
    exitCandidate: toExitCandidate({ text: menuCandidate })
  };
}

/**
 * Un mensaje de texto con este texto crudo lo atendería antes de la regla de campaña (E27) otra regla de la escalera,
 * fuera de un flujo: renovar (E11), cliente (E15), retomar (E16), regresar al menú (E17), solo dígitos (E25) o "solo…"
 * (E26). Una frase así no puede ser de campaña: el prospecto nunca entraría al flujo (spec-13).
 */
export function isTakenByEarlierRule(input: TextInput): boolean {
  const forms = toTextForms(input);
  return (
    renewalEntryFromMessage({ type: "text", buttonText: undefined, text: input.text }) === "TEXT" ||
    isClienteText(input) ||
    isResumeCommand({ text: forms.exitCandidate }) ||
    isReturnToMenuCommand({ text: forms.exitCandidate }) ||
    isUnsignedInteger({ text: forms.menuCandidateCompact }) ||
    isSoloPrefixText({ text: forms.menuCandidate })
  );
}

/**
 * Llave de campaña del mensaje (spec-03, spec-13): compara el mensaje **completo** compactado contra el catálogo
 * (solo coincidencia exacta, para no secuestrar "quiero hablar con un asesor" ni "¿cómo aplico?"). Devuelve la llave
 * tal como está en el catálogo, o `null`. El catálogo entra por parámetro: son las llaves activas de BD (spec-06).
 */
export function matchCampaignKeyword(input: CampaignKeywordMatchInput): CampaignKeyword | null {
  const { compactText, catalog } = input;
  if (!compactText) return null;
  const match = catalog.find((keyword) => toCompactText({ text: keyword }) === compactText);
  return match ?? null;
}

/** Todas las señales del texto (P8) de un mensaje ya entendido; la llave de campaña, contra el catálogo activo. */
export function readTextSignals(input: ReadTextSignalsInput): IncomingTextSignals {
  const { content, campaignCatalog } = input;
  const forms = toTextForms({ text: content.text });
  return {
    ...forms,
    campaignKeyword: matchCampaignKeyword({ compactText: forms.menuCandidateCompact, catalog: campaignCatalog })
  };
}
