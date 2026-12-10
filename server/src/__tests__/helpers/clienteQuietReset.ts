// Antes de cada caso: frontera falsa del proyecto "clientes" en su estado base (helpers/clienteModuleMocks.ts) y la
// consola y los logs callados, para que la salida del test no se llene de líneas del logger. Lo comparten los tests de
// spec-08 (rutas del panel y flows de asesor y menú principal). Al importarlo registra el hook.
import { afterEach, beforeEach, vi } from 'vitest';
import { resetClienteMocks } from './clienteModuleMocks.js';

beforeEach(() => {
  resetClienteMocks();
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});
