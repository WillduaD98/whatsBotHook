// Types de los listados paginados del panel que comparten varios dominios (créditos, comprobantes…). Solo types (§2).

/** Parámetros crudos de paginación del query string, antes de validarlos (frontera, §17). */
export type PageQueryInput = {
  page: unknown;
  pageSize: unknown;
};

/** Entrada de la lectura de un entero del query string: el valor crudo y el que se usa si no es un número. */
export type QueryIntegerInput = {
  raw: unknown;
  fallback: number;
};

/** Página ya validada: número de página (desde 1) y tamaño (1 al tope). */
export type PageWindow = {
  page: number;
  pageSize: number;
};

/** Una página de un listado: sus elementos, el total de coincidencias y qué página/tamaño se pidió. */
export type ListPage<TItem> = PageWindow & {
  items: TItem[];
  total: number;
};
