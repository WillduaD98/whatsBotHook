// Lectura de la paginación que manda el panel en el query string (puro): la comparten todos los listados.
import { LIST_DEFAULT_PAGE, LIST_DEFAULT_PAGE_SIZE, LIST_MAX_PAGE_SIZE } from "../shared/pagination.constants.js";
import type { PageQueryInput, PageWindow, QueryIntegerInput } from "../shared/pagination.types.js";

/** Entero del query string; si no es un número, el valor por defecto (`"abc"`, vacío o ausente). */
function readQueryInteger(input: QueryIntegerInput): number {
  return Number.parseInt(String(input.raw ?? input.fallback), 10) || input.fallback;
}

/** Página ≥ 1 y tamaño entre 1 y el tope; lo que no sea número toma el valor por defecto. */
export function readPageWindow(input: PageQueryInput): PageWindow {
  const page = readQueryInteger({ raw: input.page, fallback: LIST_DEFAULT_PAGE });
  const pageSize = readQueryInteger({ raw: input.pageSize, fallback: LIST_DEFAULT_PAGE_SIZE });
  return { page: Math.max(1, page), pageSize: Math.min(LIST_MAX_PAGE_SIZE, Math.max(1, pageSize)) };
}
