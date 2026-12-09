// Schema de Zod de las variables de entorno (frontera, §17): `process.env` entra como texto suelto y se valida aquí
// antes de usarse. Solo exige lo que el arranque ya exigía (spec-12): las obligatorias no pueden venir vacías; las
// demás son opcionales y sus valores por defecto y conversiones los aplica config/env.ts, igual que antes.
import { z } from "zod";

/** Variable que el server necesita para arrancar: texto no vacío. */
const requiredEnvText = z.string().min(1);

/** Variable opcional: puede faltar o venir vacía. */
const optionalEnvText = z.string().optional();

/** Variables de entorno que lee el server. Las que no están aquí se ignoran. */
export const envSchema = z.object({
  PORT: optionalEnvText,
  VERIFY_TOKEN: requiredEnvText,
  WHATSAPP_TOKEN: requiredEnvText,
  PHONE_NUMBER_ID: requiredEnvText,
  GRAPH_VERSION: requiredEnvText,
  META_APP_SECRET: requiredEnvText,
  MONGODB_URI: requiredEnvText,
  JWT_SECRET: requiredEnvText,
  CONTACTO_TEL: optionalEnvText,
  AUTH_USERNAME: optionalEnvText,
  AUTH_USERS: optionalEnvText,
  AUTH_PASSWORD_HASH: optionalEnvText,
  AUTH_PASSWORD_PLAIN: optionalEnvText,
  AUTH_PASSWORD_PEPPER: optionalEnvText,
  // Eventos del Embudo a Meta (spec-17): opcionales; si falta alguna, la función queda apagada.
  META_CAPI_TOKEN: optionalEnvText,
  META_DATASET_ID: optionalEnvText,
  META_WABA_ID: optionalEnvText,
  // IA de "no te entendí" (spec-23): opcional; sin ella la IA queda apagada.
  ANTHROPIC_API_KEY: optionalEnvText,
  // Limpieza de prospectos inactivos (spec-34): solo "true" la enciende; sin ella no se borra nada.
  PROSPECT_PURGE_ENABLED: optionalEnvText
});
