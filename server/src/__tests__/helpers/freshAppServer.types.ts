// Types del servidor de prueba con la app recién cargada en cada caso (helpers/freshAppServer.ts, spec-48). Solo types.
import type { Router } from 'express';

/** Entrada de `useFreshAppPerCase`: carga (con `import()` dinámico) los routers que se montan bajo `/api`. */
export type FreshAppServerInput = {
  loadRouters: () => Promise<Router[]>;
};

/** El servidor de prueba: la URL base, lista desde el `beforeAll` del archivo. */
export type FreshAppServer = {
  baseUrl: string;
};
