// Types de `withoutUndefined` (spec-39): un objeto sin las llaves cuyo valor es `undefined`, para escribirlo en Mongo
// con `exactOptionalPropertyTypes` (mongoose 9 no acepta `undefined` en un campo opcional). Solo types (§2).

/** Entrada de `withoutUndefined`: el objeto del que se quitan las llaves sin valor. */
export type DefinedFieldsInput<TFields extends object> = {
  fields: TFields;
};

/**
 * El mismo objeto con cada llave opcional y sin `undefined` en su valor: la llave viene con su valor (que puede ser
 * `null`, `0`, `""` o `false`) o no viene. `& ({} | null)` es "cualquier valor menos `undefined`" (deja pasar `null`).
 */
export type DefinedFields<TFields extends object> = {
  [Key in keyof TFields]?: TFields[Key] & ({} | null);
};
