// Parser CSV mínimo y puro (spec-03b paso 2a): separa líneas y campos respetando comillas dobles. Lo usa la carga
// de créditos del panel; vive en utils/ para que el controller quede delgado (§7) y sus regex tengan nombre (§4).
import type { TextInput } from "../shared/text.types.js";

/**
 * Marca de orden de bytes (BOM, U+FEFF) que Excel pone al inicio de un CSV en UTF-8. Se arma desde su código
 * (y no escrita dentro de una regex) porque el carácter es invisible y un editor podría borrarlo sin que se note.
 */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** Fin de línea en cualquier formato: Windows (`\r\n`), Mac clásico (`\r`) o Unix (`\n`). */
const LINE_BREAK = /\r\n|\r|\n/;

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

/** Filas de un CSV (cada una ya separada en campos): sin BOM inicial y sin líneas vacías. */
export function parseCsv(input: TextInput): string[][] {
  const lines = stripLeadingBom(input).split(LINE_BREAK).filter((line) => line.length > 0);
  return lines.map((line) => parseCsvLine({ text: line }));
}
