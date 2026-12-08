// Types de las funciones de rutas de archivo de `utils/paths.ts` (spec-23). Solo types (§2).

/** Entrada de `isInsideFolder`: la carpeta y la ruta a revisar, las dos absolutas. */
export type FolderContainsInput = {
  folder: string;
  path: string;
};
