// Types de la BD falsa de las marcas del sistema (spec-56 E1b-1, helpers/systemFlagStore.ts). Solo types (CLAUDE.md §2).

/** Una marca guardada, como la deja la app: su llave, su dueño y hasta cuándo vale. */
export type FakeSystemFlag = {
  key: string;
  ownerId: string;
  expiresAt: Date;
};

/** Filtro de la toma: la marca de esa llave solo si ya venció (`expiresAt <= now`). */
export type FakeFlagAcquireFilter = {
  key: string;
  expiresAt: { $lte: Date };
};

/** Filtro de la renovación y de la liberación: la marca de esa llave solo si es de ese dueño. */
export type FakeFlagOwnerFilter = {
  key: string;
  ownerId: string;
};

/** Filtro de la lectura: la marca de esa llave. */
export type FakeFlagKeyFilter = {
  key: string;
};

/** Actualización de la toma (dueño y vencimiento) o de la renovación (solo vencimiento). */
export type FakeFlagUpdate = {
  $set: { ownerId?: string; expiresAt: Date };
};

/** Entrada de `givenSystemFlag`: la marca a sembrar. */
export type GivenSystemFlagInput = {
  flag: FakeSystemFlag;
};

/** Entrada de `failSystemFlagRead`: el error con que truena la próxima lectura de la marca. */
export type FailSystemFlagReadInput = {
  error: Error;
};

/** Entrada de `givenUploadInProgress` (creditsUploadLock.routes.test.ts): si la marca de otra carga sigue vigente o ya venció. */
export type UploadInProgressInput = {
  active: boolean;
};

/** Entrada de `at` (creditsUploadLock.service.test.ts): la hora (ISO) a la que se mueve el reloj congelado. */
export type ClockAtInput = {
  iso: string;
};
