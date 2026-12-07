// Types de los lectores tolerantes de datos externos sin forma garantizada (payload de Meta, campos `Mixed` de BD):
// los usan el webhook y el mapper de mensajes entrantes, por eso viven en `shared/` (§2). Solo types.

/** Objeto (no `null` ni arreglo) cuyas claves se pueden leer, sin saber todavía qué trae cada una. */
export type UnknownRecord = Record<string, unknown>;

/** Entrada de un lector tolerante: un valor externo cuya forma no se conoce (frontera, §17). */
export type UnknownValueInput = {
  value: unknown;
};

/** Entrada de `readField`: el valor externo y la clave que se quiere leer de él. */
export type UnknownFieldInput = {
  source: unknown;
  key: string;
};
