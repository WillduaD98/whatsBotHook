// Configuración del server desde las variables de entorno (§14): se cargan con dotenv, se validan con Zod (§17) y se
// arma el objeto `env` que usa el resto del código. Si falta una obligatoria, el arranque falla nombrando solo la
// variable, nunca su valor.
import dotenv from "dotenv";
import { envSchema } from "../schemas/env.schema.js";
import type { AiRouterConfig } from "../types/aiRouter.types.js";
import type { Env, MetaEventsConfig, ParsedEnv } from "../types/env.types.js";

dotenv.config();

/** Puerto cuando `PORT` falta o viene vacío. */
const DEFAULT_PORT = 3000;

/** Valida `process.env`; si algo no pasa, lanza con los nombres de las variables (sin valores). */
function readEnv(): ParsedEnv {
  const parsed = envSchema.safeParse(process.env);
  if (parsed.success) return parsed.data;
  const names = parsed.error.issues.map((issue) => issue.path.join("."));
  throw new Error(`Missing env var: ${names.join(", ")}`);
}

const parsedEnv = readEnv();

/** Los eventos a Meta (spec-17) solo se encienden con sus 3 variables, no vacías; si falta alguna, `null`. */
function readMetaEventsConfig(input: ParsedEnv): MetaEventsConfig | null {
  const { META_CAPI_TOKEN: token, META_DATASET_ID: datasetId, META_WABA_ID: wabaId } = input;
  return token && datasetId && wabaId ? { token, datasetId, wabaId } : null;
}

/** La IA de "no te entendí" (spec-23) solo se enciende con `ANTHROPIC_API_KEY` no vacía; si falta, `null`. */
function readAiRouterConfig(input: ParsedEnv): AiRouterConfig | null {
  return input.ANTHROPIC_API_KEY ? { apiKey: input.ANTHROPIC_API_KEY } : null;
}

/** Configuración validada del server. */
export const env: Env = {
  PORT: Number(parsedEnv.PORT || DEFAULT_PORT),
  VERIFY_TOKEN: parsedEnv.VERIFY_TOKEN,
  WHATSAPP_TOKEN: parsedEnv.WHATSAPP_TOKEN,
  PHONE_NUMBER_ID: parsedEnv.PHONE_NUMBER_ID,
  GRAPH_VERSION: parsedEnv.GRAPH_VERSION,
  META_APP_SECRET: parsedEnv.META_APP_SECRET,
  MONGODB_URI: parsedEnv.MONGODB_URI,
  JWT_SECRET: parsedEnv.JWT_SECRET,
  CONTACTO_TEL: parsedEnv.CONTACTO_TEL || "",
  // Igual que antes: las AUTH_* solo se agregan al objeto si vienen definidas y no vacías.
  ...(parsedEnv.AUTH_USERNAME ? { AUTH_USERNAME: parsedEnv.AUTH_USERNAME } : {}),
  ...(parsedEnv.AUTH_USERS ? { AUTH_USERS: parsedEnv.AUTH_USERS } : {}),
  ...(parsedEnv.AUTH_PASSWORD_HASH ? { AUTH_PASSWORD_HASH: parsedEnv.AUTH_PASSWORD_HASH } : {}),
  ...(parsedEnv.AUTH_PASSWORD_PLAIN ? { AUTH_PASSWORD_PLAIN: parsedEnv.AUTH_PASSWORD_PLAIN } : {}),
  ...(parsedEnv.AUTH_PASSWORD_PEPPER ? { AUTH_PASSWORD_PEPPER: parsedEnv.AUTH_PASSWORD_PEPPER } : {}),
  metaEvents: readMetaEventsConfig(parsedEnv),
  aiRouter: readAiRouterConfig(parsedEnv),
  // Spec-34: sale apagada; solo el texto exacto "true" enciende el borrado.
  prospectPurgeEnabled: parsedEnv.PROSPECT_PURGE_ENABLED === "true",
  // Spec-61: el disco de media, ya validado (absoluto, sin barra final, fuera del repo); `null` = dentro de `server/`.
  mediaRoot: parsedEnv.MEDIA_ROOT ?? null
};
