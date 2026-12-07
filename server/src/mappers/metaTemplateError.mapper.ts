// Traduce el rechazo de Meta al enviar una plantilla a un error del piloto que el operador entiende (puro).
import type { MetaTemplateErrorInput, PilotoErrorCode, PilotoMetaRejection } from "../types/piloto.types.js";

/**
 * Códigos de Graph conocidos para plantillas → su error del piloto. Cualquier otro rechazo de Meta sale como
 * META_RECHAZO con su descripción.
 */
const PILOT_ERROR_BY_META_CODE = new Map<number, PilotoErrorCode>([
  [131008, "META_VARIABLES_NO_COINCIDEN"], // falta un parámetro requerido
  [132000, "META_VARIABLES_NO_COINCIDEN"], // el número de parámetros no coincide
  [132012, "META_VARIABLES_NO_COINCIDEN"], // el formato de un parámetro no coincide
  [132001, "META_PLANTILLA_NO_EXISTE"], // no existe con ese nombre/idioma
  [132005, "META_TEXTO_MUY_LARGO"], // ya con las variables, el texto excede el límite
  [132015, "META_PLANTILLA_PAUSADA"],
  [132016, "META_PLANTILLA_PAUSADA"] // deshabilitada
]);

/**
 * El rechazo de Meta como error del piloto, con el código y la descripción de Meta para mostrarlos en el panel.
 * `null` = no hay respuesta de Meta (red, timeout): eso es falla nuestra y sigue saliendo como 500.
 */
export function toPilotoErrorFromMeta(input: MetaTemplateErrorInput): PilotoMetaRejection | null {
  const error = input.response?.error;
  if (!error) return null;
  const description = error.error_data?.details ?? error.message ?? "sin descripción";
  return {
    code: (error.code !== undefined && PILOT_ERROR_BY_META_CODE.get(error.code)) || "META_RECHAZO",
    detail: `#${error.code ?? "?"} ${description}`
  };
}
