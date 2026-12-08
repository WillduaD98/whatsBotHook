// Types compartidos por los setups que aíslan módulos con `vi.mock` (setup/clientes.setup.ts y setup/escalera.setup.ts).
// Solo types (CLAUDE.md §2).

/** Exports reales de un módulo aislado (lo que da `importOriginal`), para conservar los que son puros. */
export type OriginalModule = Record<string, unknown>;
