// Servidor HTTP de prueba en un puerto efímero de 127.0.0.1 para tests de punta a punta de rutas Express o de un
// servidor externo simulado (spec-03b paso 2a; spec-03c: único arranque de servidores en los tests). Evita repetir
// en cada archivo el arranque/cierre con listen(0) + lectura del puerto.
import http from 'http';
import type { HttpTestServer, HttpTestServerInput } from './httpTestServer.types.js';

/** Arranca `handler` en un puerto libre y devuelve el server y su URL base (`http://127.0.0.1:<puerto>`). */
export async function startHttpTestServer(input: HttpTestServerInput): Promise<HttpTestServer> {
  const server = http.createServer(input.handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('El server de prueba no expuso un puerto TCP');
  return { server, port: address.port, baseUrl: `http://127.0.0.1:${address.port}` };
}

/** Cierra el server de prueba y espera a que suelte el puerto. */
export async function stopHttpTestServer(input: HttpTestServer): Promise<void> {
  await new Promise<void>((resolve) => input.server.close(() => resolve()));
}
