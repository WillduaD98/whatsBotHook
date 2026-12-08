// Worker de los eventos del Embudo a Meta (spec-17): cada minuto reclama hasta `META_EVENTS_BATCH_SIZE` pendientes y
// los manda uno por petición (uno viejo no tumba a los demás). Un evento de más de 7 días vence sin mandarse. El
// reintento es solo diferido, con backoff en un tic posterior (§19). Si faltan las variables, no arranca. Logs sin PII:
// solo evento, estado, intentos y llave (§22).
import cron from "node-cron";
import { env } from "../config/env.js";
import { buildMetaEventBody, classifyMetaSend, isExpiredMetaEvent } from "../mappers/metaEvents.mapper.js";
import { META_EVENTS_BATCH_SIZE } from "../shared/limits.constants.js";
import type { MetaEventSendInput, MetaEventsTickInput, MetaSendOutcome } from "../types/metaEvents.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { postMetaEvent } from "./metaEventsClient.service.js";
import { claimNextMetaEvent, saveMetaEventOutcome } from "./metaEventsOutbox.service.js";

const log = createLogger("meta-events-worker");

/** Expresión de node-cron (5 campos): un tic por minuto. */
const META_EVENTS_CRON_EXPRESSION = "* * * * *";

/** Un tic sigue corriendo en esta instancia: el siguiente se salta para que no se encimen. */
let tickRunning = false;

/** Manda un evento ya reclamado (o lo vence si es viejo) y decide su desenlace. */
async function sendClaimedEvent(input: MetaEventSendInput): Promise<MetaSendOutcome> {
  const { event, config, now } = input;
  if (isExpiredMetaEvent({ eventTime: event.eventTime, now })) return { status: "EXPIRED" };
  const body = buildMetaEventBody({ event, wabaId: config.wabaId });
  const result = await postMetaEvent({ body, config, graphVersion: env.GRAPH_VERSION });
  return classifyMetaSend({ result, attempts: event.attempts, now: new Date() });
}

/** Reclama y manda hasta `META_EVENTS_BATCH_SIZE` eventos, uno tras otro; para cuando ya no hay pendientes. */
export async function runMetaEventsTick(input: MetaEventsTickInput): Promise<void> {
  for (let sent = 0; sent < META_EVENTS_BATCH_SIZE; sent++) {
    const now = new Date();
    const event = await claimNextMetaEvent({ now });
    if (!event) return;
    const outcome = await sendClaimedEvent({ event, config: input.config, now });
    await saveMetaEventOutcome({ id: event._id, outcome });
    log.info("Evento a Meta", { eventName: event.eventName, status: outcome.status, attempts: event.attempts, dedupeKey: event.dedupeKey });
  }
}

/** Un tic que nunca tumba el proceso: si falla, se loguea sin PII y el siguiente lo retoma (lo reclamado vuelve solo). */
async function tickSafely(input: MetaEventsTickInput): Promise<void> {
  if (tickRunning) return;
  tickRunning = true;
  try {
    await runMetaEventsTick(input);
  } catch (error: unknown) {
    log.error("Falló el envío de eventos a Meta", { error: toSafeErrorFields(error) });
  } finally {
    tickRunning = false;
  }
}

/**
 * Arranca el worker si los eventos a Meta están configurados; si falta alguna variable, lo dice una vez (sin valores)
 * y no programa nada. No hace una primera pasada al arrancar: un Meta caído no debe frenar el arranque.
 */
export function startMetaEventsWorker(): void {
  const config = env.metaEvents;
  if (!config) {
    log.info("Eventos a Meta desactivados");
    return;
  }
  cron.schedule(META_EVENTS_CRON_EXPRESSION, () => tickSafely({ config }));
}
