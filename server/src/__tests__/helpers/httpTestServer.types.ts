// Types del servidor HTTP de prueba (helpers/httpTestServer.ts). Solo types (CLAUDE.md §2).
import type { RequestListener, Server } from 'http';

/**
 * Entrada de `startHttpTestServer`: quien atiende las peticiones. Una app Express ya armada con las rutas bajo
 * prueba, o un handler de `http` puro (p.ej. un "Meta" local que responde lo que el test necesita).
 */
export type HttpTestServerInput = {
  handler: RequestListener;
};

/** Entrada de un GET de listado: el query string tal cual va después de `?` (ej. `page=2&pageSize=10`). */
export type HttpQueryInput = {
  query: string;
};

/** Entrada de un PATCH JSON: el id del recurso en la ruta y el body tal cual lo manda el panel. */
export type HttpPatchInput = {
  id: string;
  body: Record<string, unknown>;
};

/** Server de prueba arrancado, su puerto y la URL base para pegarle con `fetch`. */
export type HttpTestServer = {
  server: Server;
  port: number;
  baseUrl: string;
};

/** Respuesta de un GET crudo (sin normalizar la ruta): el status y el body en texto, para revisar que no se filtre nada. */
export type RawHttpResponse = {
  status: number;
  body: string;
};
