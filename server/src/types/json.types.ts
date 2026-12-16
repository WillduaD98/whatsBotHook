// Types de la lectura de un texto JSON de fuera (utils/json.ts, spec-60). Solo types (§2).

/** Resultado de leer un texto como JSON: el valor sin revisar (`unknown`, lo revisa su schema) o que no era JSON. */
export type JsonTextOutcome = { ok: true; value: unknown } | { ok: false };
