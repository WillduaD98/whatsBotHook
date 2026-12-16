// Types de la configuración del server: lo que entra de `process.env` ya validado y el objeto `env` que usa el resto
// del código. Solo types (§2).
import type { z } from "zod";
import type { envSchema } from "../schemas/env.schema.js";
import type { AiRouterConfig } from "./aiRouter.types.js";

/** Variables de entorno tal como salen de `envSchema` (texto; las opcionales pueden faltar). */
export type ParsedEnv = z.infer<typeof envSchema>;

/**
 * Configuración del server (`env` de config/env.ts). Las `AUTH_*` solo existen si vienen definidas y no vacías; que
 * exista al menos un usuario lo valida auth.service.ts al construir la lista de usuarios.
 */
export type Env = {
  PORT: number;
  VERIFY_TOKEN: string;
  WHATSAPP_TOKEN: string;
  PHONE_NUMBER_ID: string;
  GRAPH_VERSION: string;
  META_APP_SECRET: string;
  MONGODB_URI: string;
  /** Usuario "original" del panel. Opcional: puede existir solo él, solo `AUTH_USERS`, o ambos. */
  AUTH_USERNAME?: string;
  /** Usuarios extra del login, "usuario1:hashBcrypt1,usuario2:hashBcrypt2"; se interpreta en auth.service.ts. */
  AUTH_USERS?: string;
  AUTH_PASSWORD_HASH?: string;
  AUTH_PASSWORD_PLAIN?: string;
  AUTH_PASSWORD_PEPPER?: string;
  JWT_SECRET: string;
  CONTACTO_TEL: string;
  /** Eventos del Embudo a Meta (spec-17); `null` si falta alguna de sus 3 variables: la función queda apagada. */
  metaEvents: MetaEventsConfig | null;
  /** IA de "no te entendí" (spec-23); `null` si falta `ANTHROPIC_API_KEY`: la IA queda apagada. */
  aiRouter: AiRouterConfig | null;
  /** Limpieza de prospectos inactivos (spec-34): `true` solo con `PROSPECT_PURGE_ENABLED=true`; apagada no borra nada. */
  prospectPurgeEnabled: boolean;
  /**
   * Disco persistente de la media (spec-61, MEDIA_ROOT): ruta absoluta validada; `null` sin ella (desarrollo y tests:
   * la media queda dentro de `server/`). En producción nunca es `null`: sin ella el server no arranca.
   */
  mediaRoot: string | null;
};

/**
 * Configuración de los eventos a Meta (spec-17): el token de eventos (secreto: nunca a logs, URLs ni errores), el
 * conjunto de datos al que se mandan y la cuenta de WhatsApp Business que los origina.
 */
export type MetaEventsConfig = {
  token: string;
  datasetId: string;
  wabaId: string;
};
