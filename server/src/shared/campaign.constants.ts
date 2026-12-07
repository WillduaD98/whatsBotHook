// Palabras y frases de campaña de la publicidad (spec-03 tarea 0, spec-06 tarea 0b, spec-13): el catálogo vive en BD
// (`CampaignKeyword`) y se edita desde el panel. Aquí quedan solo los valores fijos: la semilla inicial, las palabras
// que no se pueden usar como campaña y las acciones del historial. Los largos y el TTL de la caché viven en
// shared/limits.constants.ts (§4).

/**
 * Semilla del catálogo (spec-06): las 4 palabras que mandaba el anuncio de Meta antes de la tarea 0b. Se siembran
 * activas al arrancar el servidor si todavía no existen; ya no es el catálogo que usa el bot.
 */
export const CAMPAIGN_KEYWORD_SEED = ["SURTIR", "APLICAR", "ASESOR", "APLICO"] as const;

/**
 * Formas compactadas que el bot ya usa para otra cosa y por eso no pueden ser de campaña (spec-06): como campaña, el
 * mismo mensaje tendría dos significados. Se compara contra la forma compactada en MAYÚSCULAS de la frase.
 * - `CLIENTE`: entra al menú de cliente (E15).
 * - `RETOMAR`: texto de retomar con botones de menú (E16).
 * - `REGRESAR`, `REGRESA`, `0`: regresar al menú principal (E17).
 * - `MENU`: menú principal (E18).
 * - `INFORMACION`: un texto que la contiene ya entra al flujo de prospectos por su cuenta (E27, spec-11).
 * - `HOLA`: saludo (intención `SALUDO`), que responde con el menú de bienvenida.
 */
export const RESERVED_CAMPAIGN_KEYWORDS = [
  "MENU",
  "CLIENTE",
  "RETOMAR",
  "REGRESAR",
  "REGRESA",
  "0",
  "INFORMACION",
  "HOLA"
] as const;

/** Acciones que se registran en el historial de una palabra (sin datos personales). */
export const CAMPAIGN_KEYWORD_ACTIONS = ["CREATED", "ACTIVATED", "DEACTIVATED"] as const;
