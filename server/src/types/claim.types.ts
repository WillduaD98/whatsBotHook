// Types del tope "una vez cada cierto tiempo" que se aparta en una sola escritura condicional (spec-35 y spec-43): el
// mensaje neutro de un bloqueado, la marca de atención de un moroso y la respuesta a un prospecto cerrado. Solo types.

/**
 * Entrada de `claimableSinceFilter`: el campo de fecha que guarda la última vez, el momento actual y cada cuánto se
 * permite (en ms, de limits.constants). `TField` acota el campo a las fechas del modelo que lo usa.
 */
export type ClaimableSinceInput<TField extends string> = {
  field: TField;
  now: Date;
  intervalMs: number;
};

/** Filtro de Mongo que deja apartar: el campo nunca se puso o ya pasó el intervalo desde la última vez. */
export type ClaimableSinceFilter = {
  $or: [Record<string, null>, Record<string, { $lte: Date }>];
};
