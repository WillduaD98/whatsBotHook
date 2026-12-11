// Sesiones del panel (spec-49): la fecha "sesiones válidas desde", guardada en Mongo para todo el panel y unos segundos
// en memoria. "Cerrar todas las sesiones" la mueve a ahora; un token emitido antes ya no vale.
import { PanelSessionPolicy } from "../models/PanelSessionPolicy.js";
import { SESSIONS_VALID_FROM_CACHE_MS } from "../shared/limits.constants.js";
import type {
  PanelSessionPolicyLean,
  SessionIssuedInput,
  SessionsValidFromCache,
  ValidFromPairInput
} from "../types/auth.types.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("panel-session");

/** Llave del único documento de la política. */
const PANEL_POLICY_KEY = "panel";

/** Última lectura de la fecha; `null` mientras no se haya leído. Un solo proceso (como el worker). */
let cache: SessionsValidFromCache | null = null;

/** La más reciente de las dos fechas (`null` = nunca se cerraron todas, cuenta como la más vieja). */
function latestValidFrom(input: ValidFromPairInput): Date | null {
  if (!input.read) return input.cached;
  if (!input.cached) return input.read;
  return input.read.getTime() >= input.cached.getTime() ? input.read : input.cached;
}

/**
 * La fecha "sesiones válidas desde" (de memoria si se leyó hace menos de `SESSIONS_VALID_FROM_CACHE_MS`). Mientras se
 * lee de Mongo alguien puede apretar el botón: esa escritura deja la memoria con un `readAtMs` más nuevo, y entonces la
 * lectura vieja NO la pisa. Esta misma petición usa la más reciente de las dos, así ningún token viejo pasa.
 */
async function readSessionsValidFrom(): Promise<Date | null> {
  const nowMs = Date.now();
  if (cache && nowMs - cache.readAtMs < SESSIONS_VALID_FROM_CACHE_MS) return cache.validFrom;
  const policy = await PanelSessionPolicy.findOne({ key: PANEL_POLICY_KEY }).lean<PanelSessionPolicyLean>();
  const read = policy?.sessionsValidFrom ?? null;
  if (!cache || cache.readAtMs < nowMs) cache = { validFrom: read, readAtMs: nowMs };
  return latestValidFrom({ read, cached: cache.validFrom });
}

/**
 * ¿El token sigue valiendo? No, si se emitió antes del último "Cerrar todas las sesiones". `iat` viene en segundos
 * enteros: un token del mismo segundo, pero de antes del cierre, también se rechaza. Borde aceptado (spec-49): quien
 * entra en el mismo segundo en que se apretó el botón recibe un token con `iat` anterior y le sale 401 de inmediato;
 * vuelve a entrar y ya pasa (lado seguro del redondeo).
 */
export async function isSessionStillValid(input: SessionIssuedInput): Promise<boolean> {
  const validFrom = await readSessionsValidFrom();
  return validFrom === null || input.issuedAtMs >= validFrom.getTime();
}

/**
 * Cierra las sesiones de TODOS los usuarios del panel, en todos los dispositivos, incluida la de quien lo pide (WD,
 * spec-49): la fecha pasa a ahora y la memoria se actualiza al momento, marcada como leída DESPUÉS de escribir (así
 * una lectura de Mongo que empezó antes no la pisa). No recibe nada del cliente; la ruta exige sesión. Evento de
 * seguridad en el log, sin datos personales.
 */
export async function revokeAllSessions(): Promise<void> {
  const now = new Date();
  await PanelSessionPolicy.updateOne({ key: PANEL_POLICY_KEY }, { $set: { sessionsValidFrom: now } }, { upsert: true });
  cache = { validFrom: now, readAtMs: Date.now() };
  log.warn("Se cerraron todas las sesiones del panel");
}
