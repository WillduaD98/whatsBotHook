// Schema de Zod de las variables de entorno (frontera, §17): `process.env` entra como texto suelto y se valida aquí
// antes de usarse. Solo exige lo que el arranque ya exigía (spec-12): las obligatorias no pueden venir vacías; las
// demás son opcionales y sus valores por defecto y conversiones los aplica config/env.ts, igual que antes. MEDIA_ROOT
// (spec-61) se valida como ruta y es obligatoria solo en producción.
import path from "path";
import { z } from "zod";
import { repoRoot } from "../config/roots.js";
import { isInsideFolder } from "../utils/paths.js";

/** Variable que el server necesita para arrancar: texto no vacío. */
const requiredEnvText = z.string().min(1);

/** Variable opcional: puede faltar o venir vacía. */
const optionalEnvText = z.string().optional();

/**
 * MEDIA_ROOT (spec-61): la carpeta del disco persistente de la media. Ruta absoluta (vacía o relativa no pasa),
 * normalizada y sin barra final ("/var/data/" → "/var/data"), que no sea la raíz del sistema ni quede dentro del
 * repo (ahí se perdería en cada deploy y podría servirse con el código).
 */
const mediaRootSchema = z
  .string()
  .refine((value) => path.isAbsolute(value))
  .transform((value) => path.resolve(value))
  .refine((value) => value !== path.parse(value).root)
  .refine((value) => !isInsideFolder({ folder: repoRoot, path: value }));

/** Variables de entorno que lee el server. Las que no están aquí se ignoran. */
const envFieldsSchema = z.object({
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
  PROSPECT_PURGE_ENABLED: optionalEnvText,
  // Disco persistente de la media (spec-61): opcional en desarrollo; en producción, obligatoria (ver `envSchema`).
  MEDIA_ROOT: mediaRootSchema.optional(),
  // Solo para decidir lo que es obligatorio en producción; el resto del código lo sigue leyendo como hasta hoy.
  NODE_ENV: optionalEnvText
});

/**
 * Las variables de entorno validadas. En producción, sin MEDIA_ROOT el server no arranca (WD, spec-61, opción A): así
 * nunca se escribe en silencio a la carpeta temporal de Render. El error nombra la variable, nunca un valor.
 */
export const envSchema = envFieldsSchema.superRefine((fields, context) => {
  if (fields.NODE_ENV === "production" && fields.MEDIA_ROOT === undefined) {
    context.addIssue({ code: "custom", path: ["MEDIA_ROOT"], message: "MEDIA_ROOT es obligatoria en producción" });
  }
});
