// Cliente HTTP de la API de conversiones de Meta (spec-17), propio con axios (decisión del especialista: sin el SDK de
// Meta). Una petición por evento, con timeout (§19). El token va solo en el encabezado `Authorization`, nunca en la
// URL ni en el cuerpo, y nada de la petición sale a los logs (§24). No interpreta la respuesta: eso es del mapper.
import axios from "axios";
import { META_EVENTS_TIMEOUT_MS } from "../shared/limits.constants.js";
import { META_GRAPH_BASE_URL } from "../shared/metaEvents.constants.js";
import type { MetaEventHttpResult, MetaEventPostInput } from "../types/metaEvents.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("meta-events-client");

/**
 * Manda un evento a `POST /{GRAPH_VERSION}/{dataset}/events`. Cualquier estado HTTP se devuelve tal cual (sin lanzar)
 * para que el mapper decida; un error de red o timeout de axios da `network`. Otro error (falla nuestra) sube (§9).
 */
export async function postMetaEvent(input: MetaEventPostInput): Promise<MetaEventHttpResult> {
  const url = `${META_GRAPH_BASE_URL}/${input.graphVersion}/${input.config.datasetId}/events`;
  try {
    const response = await axios.post<unknown>(url, input.body, {
      headers: { Authorization: `Bearer ${input.config.token}`, "Content-Type": "application/json" },
      timeout: META_EVENTS_TIMEOUT_MS,
      validateStatus: () => true
    });
    return { kind: "http", status: response.status, body: response.data };
  } catch (error: unknown) {
    if (!axios.isAxiosError(error)) throw error;
    log.warn("Meta no respondió al evento; se reintenta después", { error: toSafeErrorFields(error) });
    return { kind: "network" };
  }
}
