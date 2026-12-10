// Quita de un objeto las llaves cuyo valor es `undefined` antes de escribirlo en Mongo (spec-39). Con mongoose 8 un
// campo `undefined` simplemente no se guardaba; mongoose 9 con `exactOptionalPropertyTypes` ya no lo acepta en los
// tipos. Así se guarda exactamente lo mismo que antes: el campo sin valor no viene.
import type { DefinedFields, DefinedFieldsInput } from "../types/definedFields.types.js";

/**
 * Copia de `fields` sin las llaves que valen `undefined`. Conserva `null`, `0`, `""` y `false` (son valores). Solo
 * las llaves propias del objeto; no lo modifica.
 */
export function withoutUndefined<TFields extends object>(input: DefinedFieldsInput<TFields>): DefinedFields<TFields> {
  const defined: DefinedFields<TFields> = {};
  for (const key in input.fields) {
    if (!Object.prototype.hasOwnProperty.call(input.fields, key)) continue;
    const value = input.fields[key];
    if (value !== undefined) defined[key] = value;
  }
  return defined;
}
