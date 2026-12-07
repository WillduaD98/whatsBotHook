// Error de Zod → campos que se pueden loguear (spec-08, decisión WD A): cuando un dato externo no cumple su schema
// se deja rastro ruidoso (§17, regla 11), pero sin datos del cliente: solo código y ruta de cada problema.
import type { SchemaIssueField, SchemaIssuesInput } from "../shared/schema.types.js";

/**
 * Los problemas del `safeParse` como { code, path } (ruta unida con "."; vacía si el problema es del valor completo).
 * Nunca incluye `message` ni el valor recibido: pueden traer teléfonos o textos del cliente (§18, §22).
 */
export function toSchemaIssueFields(input: SchemaIssuesInput): SchemaIssueField[] {
  return input.error.issues.map((issue) => ({ code: issue.code, path: issue.path.map(String).join(".") }));
}
