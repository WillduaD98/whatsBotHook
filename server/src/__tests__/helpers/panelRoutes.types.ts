// Types de los tests de las rutas del panel que se quedan tras spec-08 (mensajes y conversaciones). Solo types (§2).
import type { JsonBody } from './broadcastTest.types.js';

/**
 * Cuerpo JSON que se manda a una ruta del panel: el objeto de siempre o, para probar los bordes (spec-08, Zod), una
 * lista o un texto suelto en lugar del objeto.
 */
export type PanelJsonBody = JsonBody | ReadonlyArray<JsonBody | string> | string;

/** Método HTTP que usan las rutas del panel bajo prueba. */
export type PanelMethod = 'GET' | 'POST' | 'PATCH';

/**
 * Entrada de `panelRequest`: ruta bajo `/api`, cuerpo JSON o formulario (archivo) y el header Authorization. Sin
 * `authorization` va el token válido del panel; `null` manda la petición sin header (para el 401).
 */
export type PanelRequestInput = {
  method: PanelMethod;
  path: string;
  json?: PanelJsonBody | undefined;
  form?: FormData;
  authorization?: string | null;
};

/**
 * Entrada de `apiRequest`: la petición del panel (PanelRequestInput) contra un servidor de prueba concreto, con el
 * header Authorization ya decidido (`null` = sin header).
 */
export type ApiRequestInput = Omit<PanelRequestInput, 'authorization'> & {
  baseUrl: string;
  authorization: string | null;
};

/** Entrada de un POST JSON de recordatorio de pago: el body tal como lo manda el panel (o una lista, para los bordes). */
export type PaymentReminderPostInput = {
  body: PanelJsonBody;
};

/** Entrada de `videoForm`: el nombre original del archivo, como lo manda el navegador. */
export type VideoFormInput = {
  filename: string;
};
