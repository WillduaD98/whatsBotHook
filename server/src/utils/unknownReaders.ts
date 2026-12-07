// Lectores tolerantes de datos externos sin forma garantizada (payload de Meta, campos `Mixed` de BD): estrechan el
// `unknown` con type guards, sin `any` ni `as` (§1). Nunca lanzan: lo que no tiene la forma esperada sale `undefined`.
// Los comparten el webhook y el mapper de mensajes entrantes (antes eran privados del mapper).
import type { UnknownFieldInput, UnknownRecord, UnknownValueInput } from "../shared/unknownReaders.types.js";

/** El valor como objeto con claves legibles; `undefined` si es `null`, un arreglo o no es objeto. */
export function readRecord(input: UnknownValueInput): UnknownRecord | undefined {
  const { value } = input;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

/** El valor como lista; `undefined` si no es un arreglo. */
export function readList(input: UnknownValueInput): unknown[] | undefined {
  return Array.isArray(input.value) ? input.value : undefined;
}

/** Texto de un campo de Meta: strings tal cual, números como texto; cualquier otra cosa → `undefined`. */
export function readString(input: UnknownValueInput): string | undefined {
  const { value } = input;
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return undefined;
}

/** Campo `key` del valor, si el valor es un objeto; si no, `undefined`. */
export function readField(input: UnknownFieldInput): unknown {
  return readRecord({ value: input.source })?.[input.key];
}
