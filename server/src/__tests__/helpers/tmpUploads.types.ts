// Types del directorio de uploads temporal de los tests (helpers/tmpUploads.ts). Solo types (CLAUDE.md §2).

/** Entrada de `tmpUploadsPaths`: prefijo del tmp dir nuevo (identifica al grupo de tests que lo creó). */
export type TmpUploadsPrefixInput = {
  prefix: string;
};

/** Entrada de `withTmpUploads`: los exports reales de `config/paths` y el prefijo del tmp dir. */
export type TmpUploadsInput<T extends object> = TmpUploadsPrefixInput & {
  original: T;
};

/** Las dos rutas de `config/paths` que apuntan al tmp dir: la raíz de uploads y cómo resolver dentro de ella. */
export type TmpUploadsPaths = {
  uploadsPath: string;
  resolveUploadsPath: (input: TmpUploadsSubdirInput) => string;
};

/** Entrada de `resolveUploadsPath` del tmp (spec-61, la misma forma que config/paths): la subcarpeta de uploads. */
export type TmpUploadsSubdirInput = {
  subdir: string;
};
