// Worker de los eventos del Embudo a Meta (spec-17): cada minuto reclama hasta `META_EVENTS_BATCH_SIZE` pendientes y
// los manda uno por petición (uno viejo no tumba a los demás). Un evento de más de 7 días vence sin mandarse, y el de
// un contacto bloqueado se cancela sin mandarse (spec-35). El
// reintento es solo diferido, con backoff en un tic posterior (§19). Si faltan las variables, no arranca. Un log por
// desenlace con qué evento de quién y por qué (spec-17 C1b), sin PII (§22).
import cron from "node-cron";
import { env } from "../config/env.js";
import { buildMetaEventBody, classifyMetaSend, isExpiredMetaEvent, metaErrorMeaning } from "../mappers/metaEvents.mapper.js";
import { META_EVENTS_BATCH_SIZE, META_EVENTS_MAX_ATTEMPTS } from "../shared/limits.constants.js";
import { META_EVENT_CANCELLED_STATUS } from "../shared/metaEvents.constants.js";
import type { MetaEventLogInput, MetaEventSendInput, MetaEventsTickInput, MetaSendOutcome } from "../types/metaEvents.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { isContactBlocked } from "./contactBlock.service.js";
import { postMetaEvent } from "./metaEventsClient.service.js";
import { claimNextMetaEvent, saveMetaEventOutcome } from "./metaEventsOutbox.service.js";

const log = createLogger("meta-events-worker");

/** Expresión de node-cron (5 campos): un tic por minuto. */
const META_EVENTS_CRON_EXPRESSION = "* * * * *";

/** Un tic sigue corriendo en esta instancia: el siguiente se salta para que no se encimen. */
let tickRunning = false;

/**
 * Manda un evento ya reclamado (o lo vence si es viejo) y decide su desenlace. Si el contacto se bloqueó mientras
 * esperaba, no sale: queda cancelado (spec-35).
 */
async function sendClaimedEvent(input: MetaEventSendInput): Promise<MetaSendOutcome> {
  const { event, config, now } = input;
  if (await isContactBlocked({ waId: event.waId })) return { status: META_EVENT_CANCELLED_STATUS };
  if (isExpiredMetaEvent({ eventTime: event.eventTime, now })) return { status: "EXPIRED" };
  const body = buildMetaEventBody({ event, wabaId: config.wabaId });
  const result = await postMetaEvent({ body, config, graphVersion: env.GRAPH_VERSION });
  return classifyMetaSend({ result, attempts: event.attempts, now: new Date() });
}

/**
 * Un log por desenlace (spec-17 C1b), para saber exactamente qué evento de quién: rechazado → error; reintento o
 * vencido → aviso; enviado → info. Con el evento, la persona del embudo (o `null` en eventos de antes de C1b; la
 * `dedupeKey` también la lleva), el intento, el código con su explicación, el subcódigo (solo el número, spec-29) y el
 * rastreo de Meta. Nunca `waId`, `ctwa_clid`, token, URL, cuerpo ni el texto de Meta (§22): ese va solo a la ficha.
 */
function logMetaEventOutcome(input: MetaEventLogInput): void {
  const { event, outcome } = input;
  const who = { eventName: event.eventName, leadId: event.leadId?.toString() ?? null, dedupeKey: event.dedupeKey };
  if (outcome.status === META_EVENT_CANCELLED_STATUS) {
    log.info("Evento a Meta cancelado: el contacto está bloqueado", who);
    return;
  }
  if (outcome.status === "EXPIRED") {
    log.warn("Evento a Meta vencido (más de 7 días)", who);
    return;
  }
  if (outcome.status === "SENT") {
    log.info("Evento a Meta enviado", { ...who, fbtraceId: outcome.fbtraceId });
    return;
  }
  const failure = {
    ...who,
    attempt: event.attempts,
    maxAttempts: META_EVENTS_MAX_ATTEMPTS,
    errorCode: outcome.errorCode,
    errorMeaning: metaErrorMeaning({ errorCode: outcome.errorCode }),
    errorSubcode: outcome.errorSubcode,
    fbtraceId: outcome.fbtraceId
  };
  if (outcome.status === "FAILED") log.error("Evento a Meta rechazado", failure);
  else log.warn("Evento a Meta falló; se reintenta", { ...failure, nextAttemptAt: outcome.nextAttemptAt.toISOString() });
}

/** Reclama y manda hasta `META_EVENTS_BATCH_SIZE` eventos, uno tras otro; para cuando ya no hay pendientes. */
export async function runMetaEventsTick(input: MetaEventsTickInput): Promise<void> {
  for (let sent = 0; sent < META_EVENTS_BATCH_SIZE; sent++) {
    const now = new Date();
    const event = await claimNextMetaEvent({ now });
    if (!event) return;
    const outcome = await sendClaimedEvent({ event, config: input.config, now });
    await saveMetaEventOutcome({ id: event._id, outcome, at: new Date() });
    logMetaEventOutcome({ event, outcome });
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
 * Arranca el worker si los eventos a Meta están configurados y lo dice una vez ("activados"); si falta alguna variable,
 * lo dice una vez ("desactivados") y no programa nada. Nunca loguea los valores. No hace una primera pasada al arrancar: un Meta caído no debe frenar el arranque.
 */
export function startMetaEventsWorker(): void {
  const config = env.metaEvents;
  if (!config) {
    log.info("Eventos a Meta desactivados");
    return;
  }
  log.info("Eventos a Meta activados");
  cron.schedule(META_EVENTS_CRON_EXPRESSION, () => tickSafely({ config }));
}
