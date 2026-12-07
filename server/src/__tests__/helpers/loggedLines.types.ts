// Types de la lectura de lo que escribió el logger en un test (helpers/loggedLines.ts). Solo types (CLAUDE.md §2).

/** Entrada de `loggedLinesAt`: el nivel de las líneas que se quieren (las de stderr: `warn` o `error`). */
export type LoggedLevelInput = {
  level: 'warn' | 'error';
};
