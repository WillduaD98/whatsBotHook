// Types de los tests de las rutas del panel que se quedan tras spec-08 (mensajes y conversaciones). Solo types (§2).
import type { JsonBody } from './broadcastTest.types.js';

/**
 * Cuerpo JSON que se manda a una ruta del panel: el objeto de siempre o, para probar los bordes (spec-08, Zod), una
 * lista o un texto suelto en lugar del objeto.
 */
export type PanelJsonBody = JsonBody | ReadonlyArray<JsonBody | string> | string;

/** Método HTTP que usan las rutas del panel bajo prueba. */
export type PanelMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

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

/** Entrada de `bearerFor`: otro usuario del panel (spec-48: dos usuarios distintos no comparten el doble clic). */
export type PanelUserInput = {
  username: string;
};

/** Entrada de `chatMessages` (messages.chatPage.routes.test.ts): del mensaje `from` al `to` (incluidos) de ese chat. */
export type ChatMessagesRangeInput = {
  from: number;
  to: number;
  waId: string;
  /** Todos con la misma fecha (desempate por id); si no, uno por segundo. */
  sameInstant?: boolean;
};

/** Entrada de `chatPage` (messages.chatPage.routes.test.ts): la consulta tal como la manda el panel (`?before=…`). */
export type ChatPageQueryInput = {
  query: string;
};

/** Entrada de `expectedPage` (messages.chatPage.routes.test.ts): los mensajes `from`..`to` del chat y `hasMore`. */
export type ExpectedChatPageInput = {
  from: number;
  to: number;
  hasMore: boolean;
  sameInstant?: boolean;
};

/** Entrada de `createdAtOf` (messages.chatPage.routes.test.ts): el número del mensaje y si todos van en el mismo instante. */
export type ChatMessageAtInput = {
  index: number;
  sameInstant: boolean | undefined;
};

/** Entrada de `chatMessageId` (messages.chatPage.routes.test.ts): el número del mensaje y su chat. */
export type ChatMessageIdInput = {
  index: number;
  waId: string;
};

/** Entrada de `cursor` (messages.chatPage.routes.test.ts): el número del mensaje del chat del panel. */
export type ChatCursorInput = {
  index: number;
};
