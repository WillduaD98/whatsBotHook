// Petición HTTP a una ruta `/api` de un servidor de prueba, con JSON o formulario y el header Authorization que pida el
// caso. La usan el arnés del panel (proyecto "clientes") y los tests de límites sobre la app real (spec-09).
import type { HttpText } from './broadcastTest.types.js';
import type { ApiRequestInput } from './panelRoutes.types.js';

/** Manda la petición y devuelve status y cuerpo como texto. */
export async function apiRequest(input: ApiRequestInput): Promise<HttpText> {
  const headers: Record<string, string> = {};
  if (input.authorization !== null) headers.Authorization = input.authorization;
  const init: RequestInit = { method: input.method, headers };
  if (input.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(input.json);
  }
  if (input.form !== undefined) init.body = input.form;
  const res = await fetch(`${input.baseUrl}/api${input.path}`, init);
  return { status: res.status, text: await res.text() };
}
