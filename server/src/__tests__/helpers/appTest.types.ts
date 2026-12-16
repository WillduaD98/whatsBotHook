// Types de los tests que levantan createApp() real en un puerto efímero (app.cors / app.webhook; spec-03c).
// Solo types (CLAUDE.md §2).
import type { ApiRequestInput } from './panelRoutes.types.js';

/** Config de CORS del caso; `undefined` = variable ausente. */
export type CorsEnvInput = {
  nodeEnv: string;
  corsOrigins?: string;
  corsOrigin?: string;
};

/** Entrada de la petición con `Origin` a /health: puerto del server, origen y si es el preflight (OPTIONS). */
export type CorsProbeInput = {
  port: number;
  origin: string;
  preflight: boolean;
};

/** Entrada de "levantar la app con esta config de CORS, sondear y cerrar". */
export type CorsProbeWithInput = {
  env: CorsEnvInput;
  origin: string;
  preflight?: boolean;
};

/** Lo que el test lee de la respuesta de CORS: status y el header Access-Control-Allow-Origin (si vino). */
export type CorsProbeResult = {
  status: number;
  allowOrigin: string | undefined;
};

/** Entrada de levantar la app del webhook: el NODE_ENV del caso (`undefined` = variable ausente). */
export type WebhookAppInput = {
  nodeEnv: string | undefined;
};

/** Entrada de "levantar la app del webhook, hacer la petición y cerrar". */
export type WithWebhookAppInput = WebhookAppInput & {
  run: (baseUrl: string) => Promise<globalThis.Response>;
};

/** Entrada de `sign`: el raw body tal cual se manda y el secreto con que se firma (HMAC-SHA256 de Meta). */
export type MetaSignatureInput = {
  body: string;
  secret: string;
};

/** Entrada de un POST /webhook: URL base del server, raw body y el header de firma (`undefined` = sin header). */
export type WebhookPostInput = {
  baseUrl: string;
  body: string;
  signature?: string | undefined;
};

/** Entrada de un POST JSON al handler del webhook (webhookController.test.ts): el payload tal como lo mandaría Meta. */
export type WebhookBodyInput = {
  body: Record<string, unknown>;
};

/** Entrada de una petición con tope de tiempo (asyncHandler.test.ts): si el server no responde, el test falla en vez de colgarse. */
export type TimedFetchInput = {
  url: string;
  init?: RequestInit | undefined;
};

/** Entrada de `mediaFilename` (media.download.test.ts): lo que distingue el nombre de cada caso. */
export type MediaFilenameSuffixInput = {
  suffix: string;
};

/** El archivo que quedó guardado (spec-48: el resultado de una descarga completa). */
export type DownloadedFileInput = {
  filename: string;
};

/** Entrada de `login` (limits.app.test.ts): el usuario y la contraseña que se mandan. */
export type LoginAttemptInput = {
  username: string;
  password: string;
};

/** Entrada de `loginStatuses` (loginRateLimit.app.test.ts, spec-48): los intentos de login, en orden. */
export type LoginStatusesInput = {
  attempts: LoginAttemptInput[];
};

/** Entrada de `repeatStatuses` (limits.app.test.ts): cuántas veces seguidas se manda la misma petición a `/api`. */
export type RepeatedRequestInput = {
  times: number;
  request: Omit<ApiRequestInput, 'baseUrl'>;
};

/** Un índice declarado en un schema de Mongoose (mediaUrl.indexes.test.ts): sus llaves y sus opciones. */
export type SchemaIndexEntry = {
  keys: Record<string, unknown>;
  options: Record<string, unknown>;
};

/** Entrada de `stubEnv` (env.schema.test.ts): las variables de entorno del caso, además de las obligatorias. */
export type EnvStubInput = {
  vars: Readonly<Record<string, string>>;
};

/** Entrada de `stubMediaRoot` (env.schema.test.ts, spec-61): MEDIA_ROOT (sin definir = no existe) y NODE_ENV del caso. */
export type MediaRootStubInput = {
  mediaRoot: string | undefined;
  nodeEnv?: string;
};

/** Entrada de `templateBody` (whatsappTemplates.service.test.ts): destino, nombre de la plantilla y sus componentes. */
export type TemplateBodyInput = {
  to: string;
  name: string;
  components: readonly object[];
};

/** Entrada de `bodyComponent` (whatsappTemplates.service.test.ts): los textos del cuerpo, en orden. */
export type BodyComponentInput = {
  texts: readonly string[];
};

/** Documento falso de la política de sesiones del panel (spec-49, `PanelSessionPolicy`): la llave y la fecha. */
export type FakePanelSessionPolicy = {
  key: string;
  sessionsValidFrom: Date;
};

/** Filtro con que panelSession.service busca o escribe la política: su llave. */
export type FakePanelSessionPolicyFilter = {
  key: string;
};

/** Actualización con que "Cerrar todas las sesiones" mueve la fecha. */
export type FakePanelSessionPolicyUpdate = {
  $set: { sessionsValidFrom: Date };
};

/** Entrada de `privateStatus` / `logoutAll` (panelSession.app.test.ts): el token con que se pide (sin `Bearer`). */
export type PanelTokenInput = {
  token: string;
};

/** Entrada de `signedToken` (panelSession.app.test.ts): el usuario del panel del token. */
export type SignedTokenInput = {
  username: string;
};

/** Entrada de `advanceClock` (panelSession.app.test.ts): cuántos ms avanza el reloj falso. */
export type ClockAdvanceInput = {
  ms: number;
};
