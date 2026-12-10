// Rechazo de Meta al mandar desde el panel (spec-29, spec-40): lee el body de error de Graph de lo que lanzó el envío
// (validado con Zod, §17), deja en el chat el mensaje "failed" con el error de Meta (la Cartera y el chat muestran "No
// entregado") y envuelve un envío para devolver el rechazo como desenlace. Lo usan el recordatorio de pago, el piloto
// y el aviso de "No cumplió condiciones" (spec-44). Sin req/res.
import axios from "axios";
import { toMetaSendRejection } from "../mappers/messageDelivery.mapper.js";
import { metaErrorResponseSchema } from "../schemas/metaErrorResponse.schema.js";
import type {
  GraphErrorReadInput,
  MetaSendRejection,
  RecordedSendInput,
  RecordedSendOutcome,
  SendRejectionRecordInput
} from "../types/metaSendError.types.js";
import type { WhatsAppMessageId } from "../types/whatsapp.types.js";
import type { MetaErrorResponseBody } from "../types/piloto.types.js";
import { createLogger } from "../utils/logger.js";
import { toSchemaIssueFields } from "../utils/schemaIssues.js";
import { saveOutgoingMessage } from "./context.service.js";

const log = createLogger("meta-send");

/**
 * El body de error de Graph dentro de lo que lanzó el envío, o `null` si no lo hay: no es un error de axios, no hubo
 * respuesta (red, timeout, DNS) o el body no tiene la forma de un error de Graph. Si no cumple el schema se deja
 * rastro en el log solo con el código y la ruta de cada problema (sin el body: puede traer datos del cliente).
 */
export function readGraphErrorBody(input: GraphErrorReadInput): MetaErrorResponseBody | null {
  if (!axios.isAxiosError<unknown>(input.error)) return null;
  const body = input.error.response?.data;
  if (body === undefined) return null;
  const parsed = metaErrorResponseSchema.safeParse(body);
  if (!parsed.success) {
    log.warn("Meta respondió un error con forma desconocida", { issues: toSchemaIssueFields({ error: parsed.error }) });
    return null;
  }
  return parsed.data;
}

/**
 * Guarda en el chat el mensaje que Meta rechazó como "failed", con su error (spec-40), y devuelve el rechazo. `null`
 * (y no guarda nada) si el body no trae `error.code`: sin código no hay rechazo que mostrar. Si guardar falla, sube.
 */
export async function recordSendRejection(input: SendRejectionRecordInput): Promise<MetaSendRejection | null> {
  const rejection = toMetaSendRejection({ response: input.response });
  if (!rejection) return null;
  await saveOutgoingMessage({ ...input.record, deliveryError: rejection.deliveryError });
  return rejection;
}

/**
 * Hace el envío y, si Meta lo rechaza con su body de error, deja en el chat el mensaje "failed" con el error y lo
 * devuelve como desenlace (quien llama decide: 502 en el recordatorio, el aviso de spec-44 lo muestra). Sin respuesta
 * de Meta (timeout, red, DNS) o con un body que no se reconoce, no guarda nada y devuelve `UNANSWERED` con el error
 * del envío (quien llama decide si lo relanza). Solo se atrapa el envío: un error al guardar el "failed" sube (§9).
 */
export async function sendRecordingRejection(input: RecordedSendInput): Promise<RecordedSendOutcome> {
  let messageId: WhatsAppMessageId | undefined;
  try {
    messageId = await input.send();
  } catch (error) {
    const response = readGraphErrorBody({ error });
    const rejection = response ? await recordSendRejection({ record: input.record, response }) : null;
    return rejection ? { kind: "REJECTED", rejection } : { kind: "UNANSWERED", error };
  }
  return { kind: "SENT", messageId };
}
