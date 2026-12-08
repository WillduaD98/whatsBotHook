// CSV mínimo y puro. Lectura (spec-03b paso 2a): separa líneas y campos respetando comillas dobles; la usa la carga
// de créditos del panel. Escritura (spec-23, punto 7): arma el texto de un CSV para Excel, protegido contra fórmulas.
// Vive en utils/ para que el controller quede delgado (§7) y sus regex tengan nombre (§4).
import type { CsvSerializeInput, CsvValueInput } from "../types/csv.types.js";
import type { TextInput } from "../types/text.types.js";

/**
 * Marca de orden de bytes (BOM, U+FEFF) que Excel pone al inicio de un CSV en UTF-8. Se arma desde su código
 * (y no escrita dentro de una regex) porque el carácter es invisible y un editor podría borrarlo sin que se note.
 */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** Fin de línea en cualquier formato: Windows (`\r\n`), Mac clásico (`\r`) o Unix (`\n`). */
const LINE_BREAK = /\r\n|\r|\n/;

/**
 * Inicios de celda que Excel u hojas de cálculo leen como fórmula (inyección CSV, OWASP): una celda de texto que
 * empieza con uno de estos lleva un `'` adelante al escribirse (spec-23, punto 7).
 */
const CSV_FORMULA_PREFIXES: readonly string[] = ["=", "+", "-", "@", "\t", "\r"];

/** Lo que se pone delante de una celda de texto que parece fórmula, para que se lea como texto. */
const FORMULA_ESCAPE = "'";

/** Separador de celdas al escribir (RFC 4180). */
const CSV_SEPARATOR = ",";

/** Fin de cada fila al escribir (RFC 4180); la última fila también lo lleva. */
const CSV_ROW_END = "\r\n";

/** El texto sin la marca BOM inicial, si la trae (solo la primera, como hace Excel). */
function stripLeadingBom(input: TextInput): string {
  return input.text.startsWith(BYTE_ORDER_MARK) ? input.text.slice(BYTE_ORDER_MARK.length) : input.text;
}

/**
 * Campos de una línea separados por comas, respetando campos entre comillas dobles (`""` dentro de comillas es una
 * comilla escapada). La línea `a,"b, c",""""` da `["a", "b, c", "\""]`.
 */
function parseCsvLine(input: TextInput): string[] {
  const line = input.text;
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch !== '"') {
        current += ch;
      } else if (line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = false;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/**
 * Una celda escrita: entre comillas dobles, con cada `"` duplicado. El texto que empieza como fórmula lleva un `'`
 * adelante; los números se escriben tal cual. Los saltos de línea dentro de la celda se quedan.
 */
function serializeCsvValue(input: CsvValueInput): string {
  const { value } = input;
  const text = typeof value === "number" ? String(value) : value;
  const looksLikeFormula = typeof value === "string" && CSV_FORMULA_PREFIXES.some((prefix) => value.startsWith(prefix));
  const safe = looksLikeFormula ? FORMULA_ESCAPE + text : text;
  // `split/join` en vez de `replaceAll`: el tsconfig del server no incluye ES2021; igual sin regex.
  return `"${safe.split('"').join('""')}"`;
}

/**
 * Las filas como archivo CSV para Excel (spec-23, punto 7): BOM al inicio (sin línea `sep=`), toda celda entre
 * comillas, `,` entre celdas y `\r\n` al final de cada fila. Sin filas → solo el BOM. No recorta ni normaliza.
 */
export function serializeCsv(input: CsvSerializeInput): string {
  const lines = input.rows.map((row) => row.map((value) => serializeCsvValue({ value })).join(CSV_SEPARATOR) + CSV_ROW_END);
  return BYTE_ORDER_MARK + lines.join("");
}

/** Filas de un CSV (cada una ya separada en campos): sin BOM inicial y sin líneas vacías. */
export function parseCsv(input: TextInput): string[][] {
  const lines = stripLeadingBom(input).split(LINE_BREAK).filter((line) => line.length > 0);
  return lines.map((line) => parseCsvLine({ text: line }));
}
