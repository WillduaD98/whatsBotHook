// Normalizaciones puras de texto e identificadores (spec-01 Tarea 0e, spec-03b): viven aquí para que mappers,
// services y flows las usen sin duplicarlas ni importar de un service (CLAUDE.md §4–§6). Toda regex de
// normalización de texto es una constante con nombre de este archivo (CLAUDE.md §4).
import type { TextInput, TruncateTextInput } from "../types/text.types.js";
import type { WaId, WaIdInput, WaIdListInput } from "../types/whatsapp.types.js";

/** Marcas diacríticas (acentos) que quedan sueltas tras `normalize("NFD")`: rango U+0300–U+036F. */
const DIACRITIC_MARKS = /[\u{0300}-\u{036f}]/gu;

/** Todo lo que no es letra minúscula sin acento ni dígito. */
const NON_ALPHANUMERIC = /[^a-z0-9]/g;

/** Todo lo que no es letra minúscula sin acento, dígito ni espacio en blanco. */
const NON_ALPHANUMERIC_OR_SPACE = /[^a-z0-9\s]/g;

/** Tres o más repeticiones seguidas de la misma letra ("holaaaa"). */
const LETTER_REPEATED_3_PLUS = /([a-z])\1{2,}/g;

/** Dos o más repeticiones seguidas del mismo carácter ("regresaal" → "regresal"). */
const CHAR_REPEATED_2_PLUS = /(.)\1+/g;

/** Uno o más espacios en blanco seguidos. */
const WHITESPACE_RUN = /\s+/g;

/** Separadores que se ignoran en un encabezado de CSV: espacios, `_` y `-` (uno o más seguidos). */
const CSV_HEADER_SEPARATORS = /[\s_-]+/g;

/** La letra `z` (se lee igual que `s` en el español de los clientes). */
const LETTER_Z = /z/g;

/** La letra `v` (se lee igual que `b` en el español de los clientes). */
const LETTER_V = /v/g;

/** Todo lo que no es dígito. */
const NON_DIGIT = /\D/g;

/**
 * 4 o más dígitos seguidos (spec-23): teléfono, número de crédito, monto o cuenta. Los números cortos ("2 fotos",
 * "a las 5") no entran: ayudan a entender el mensaje y no identifican a nadie. Sin `\b`, "CR123456" también entra.
 */
const DIGIT_RUN_TO_MASK = /\d{4,}/g;

/** Carácter que reemplaza cada dígito tapado. */
const MASKED_DIGIT = "#";

/** Lo que se agrega al final de un texto recortado. */
const TRUNCATION_MARK = "…";

/** Separadores de una lista escrita en una celda ("4|8|12", "4;8", "4, 8", "4 8"): uno o más seguidos. */
const LIST_CELL_SEPARATORS = /[|;,\s]+/;

/** Comillas dobles: romperían el `filename="…"` de una cabecera multipart. */
const DOUBLE_QUOTES = /"/g;

/** El texto sin comillas dobles (para meterlo entre comillas en una cabecera, p. ej. el nombre de un archivo). */
export function stripDoubleQuotes(input: TextInput): string {
  return input.text.replace(DOUBLE_QUOTES, "");
}

/**
 * Forma canónica de un número de crédito (llave de búsqueda e índice de `Credit`): solo sus dígitos
 * ("CR-000.123" → "000123"). Es la única función de "solo dígitos" del repo: también limpia un waId escrito con
 * espacios o guiones antes de `normalizeTo`.
 */
export function normalizeCreditNumber(input: TextInput): string {
  return input.text.replace(NON_DIGIT, "");
}

/**
 * Tapa cada secuencia de 4 o más dígitos, dígito por dígito con "#", sin cambiar el largo ("mi tel 5512345678, 2
 * fotos" → "mi tel ##########, 2 fotos"). Es otra regla que la del logger (que tapa 10+ y deja los 4 últimos).
 */
export function maskLongDigitRuns(input: TextInput): string {
  return input.text.replace(DIGIT_RUN_TO_MASK, (run) => MASKED_DIGIT.repeat(run.length));
}

/**
 * El texto con a lo más `maxLength` caracteres, contados por code points (un emoji no se parte): si cabe, queda
 * igual; si no, los primeros `maxLength` más "…".
 */
export function truncateText(input: TruncateTextInput): string {
  const characters = Array.from(input.text);
  if (characters.length <= input.maxLength) return input.text;
  return characters.slice(0, input.maxLength).join("") + TRUNCATION_MARK;
}

/** Palabras de un texto separadas por espacios, sin vacíos ("  ana  maría " → ["ana", "maría"]). */
export function splitWords(input: TextInput): string[] {
  return input.text.trim().split(WHITESPACE_RUN).filter((word) => word !== "");
}

/** Valores de una lista escrita en una celda del CSV, sin vacíos ("12;4 8|4" → ["12", "4", "8", "4"]). */
export function splitListCell(input: TextInput): string[] {
  return input.text.split(LIST_CELL_SEPARATORS).filter((part) => part !== "");
}

/**
 * Minúsculas, sin espacios de borde y sin acentos ("  Menú " → "menu"). Conserva signos y espacios internos.
 * Es el `menuCandidate` del bot y la base de las demás normalizaciones de texto.
 */
export function stripAccents(input: TextInput): string {
  return (input.text || "").trim().toLowerCase().normalize("NFD").replace(DIACRITIC_MARKS, "");
}

/**
 * Quita todo lo que no sea letra minúscula sin acento o dígito, sin más normalización (no baja mayúsculas ni quita
 * acentos): "jp-g" → "jpg", "PDF" → "". Para texto que ya viene en minúsculas, como una extensión de archivo.
 */
export function keepLowercaseAlphanumeric(input: TextInput): string {
  return input.text.replace(NON_ALPHANUMERIC, "");
}

/**
 * Solo letras `[a-z]` y dígitos, desde texto crudo: aplica `stripAccents` y quita espacios y signos
 * ("¡Sí, quiero!" → "siquiero", "¡Súrtir!" → "surtir"). Sobre texto ya sin acentos da el mismo resultado.
 */
export function toCompactText(input: TextInput): string {
  return stripAccents(input).replace(NON_ALPHANUMERIC, "");
}

/**
 * Forma tolerante a faltas para comparar órdenes ("regresar al menú", "regrezar", "menuu"), desde texto crudo:
 * compacto (`toCompactText`), `z→s`, `v→b` y letras repetidas a una ("regresar al menu" → "regresaralmenu",
 * "regresa al menu" → "regresalmenu").
 */
export function toExitCandidate(input: TextInput): string {
  return toCompactText(input)
    .replace(LETTER_Z, "s")
    .replace(LETTER_V, "b")
    .replace(CHAR_REPEATED_2_PLUS, "$1");
}

/** Quita todos los espacios en blanco ("santa maria" → "santamaria"). */
export function removeWhitespace(input: TextInput): string {
  return input.text.replace(WHITESPACE_RUN, "");
}

/**
 * Clave sin espacios para comparar textos de botón: `normalizeText` y luego `removeWhitespace`
 * ("Ya pagué ✅" y "ya pague" → "yapague").
 */
export function toSpacelessKey(input: TextInput): string {
  return removeWhitespace({ text: normalizeText(input.text) });
}

/**
 * Clave de un encabezado de CSV: `stripAccents` y sin espacios, `_` ni `-`, para que "Número Crédito",
 * " numero_credito " y "NUMEROCREDITO" den la misma clave ("numerocredito").
 */
export function toCsvHeaderKey(input: TextInput): string {
  return stripAccents(input).replace(CSV_HEADER_SEPARATORS, "");
}

/**
 * Texto canónico para comparar lo que escribe el cliente: minúsculas, sin acentos, letras repetidas
 * reducidas ("holaaaa" → "holaa"), signos → espacio y espacios colapsados con trim.
 */
export function normalizeText(input: string): string {
  return stripAccents({ text: input })
    .replace(LETTER_REPEATED_3_PLUS, "$1$1")
    .replace(NON_ALPHANUMERIC_OR_SPACE, " ")
    .replace(WHITESPACE_RUN, " ")
    .trim();
}


/** Prefijo de México en el formato interno del waId (`52` + 10 dígitos). */
const MX_PREFIX = "52";

/** Prefijo de México con el `1` de móvil, como a veces llega de Meta o se carga (`521` + 10 dígitos). */
const MX_MOBILE_PREFIX = "521";

/** Dígitos del número nacional mexicano, después del prefijo. */
const MX_NATIONAL_LENGTH = 10;

/**
 * waId en el formato interno: el prefijo mexicano `521` + 10 dígitos pasa a `52…` (el `1` es indicativo de móvil);
 * cualquier otro valor se devuelve igual.
 */
export function normalizeTo(input: WaIdInput): WaId {
  const { waId } = input;
  const isMobileFormat = waId.startsWith(MX_MOBILE_PREFIX) && waId.length === MX_MOBILE_PREFIX.length + MX_NATIONAL_LENGTH;
  return isMobileFormat ? MX_PREFIX + waId.slice(MX_MOBILE_PREFIX.length) : waId;
}

/**
 * El número en el formato interno y, si es de México, también con el `1` de móvil (`52…` y `521…`), para buscar a la
 * persona aunque esté guardada en el otro formato (spec-34: ante la duda, no se borra).
 */
export function waIdVariants(input: WaIdInput): WaId[] {
  const canonical = normalizeTo(input);
  const isMexican = canonical.startsWith(MX_PREFIX) && canonical.length === MX_PREFIX.length + MX_NATIONAL_LENGTH;
  return isMexican ? [canonical, MX_MOBILE_PREFIX + canonical.slice(MX_PREFIX.length)] : [canonical];
}

/** Las variantes de varios números, sin repetir (para buscar con `$in`). */
export function waIdListVariants(input: WaIdListInput): WaId[] {
  return [...new Set(input.waIds.flatMap((waId) => waIdVariants({ waId })))];
}
