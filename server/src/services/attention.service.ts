// Guarda la solicitud de atención personalizada en la conversación (spec-14 A4a): el nombre que ya tenemos, empezarla,
// cada transición de estado (atómica y validada, §16 regla 9), el motivo juntado en varios mensajes, la hora de la
// última respuesta del panel y el contador de "no entendí" seguidos. Nada de esto va a los logs (nombre y motivo son datos personales, §18).
import { isAllowedAttentionTransition, firstAttentionStatus } from "../mappers/attention.mapper.js";
import { Conversation } from "../models/Conversation.js";
import { ASESOR_STAGE } from "../shared/asesor.constants.js";
import { ATTENTION_INTENT, ATTENTION_REASON_SEPARATOR, ATTENTION_STAGE } from "../shared/attention.constants.js";
import { MAX_ATTENTION_REASON_LENGTH, MAX_ATTENTION_REASON_MESSAGES } from "../shared/limits.constants.js";
import type {
  AttentionLookupInput,
  AttentionMoveInput,
  AttentionNameInput,
  AttentionReasonInput,
  AttentionRequestWriteInput,
  AttentionStartInput,
  AttentionStatus,
  PanelReplyInput,
  QueuedAttentionStartInput,
  UnknownCountLean
} from "../types/attention.types.js";
import { normalizeTo } from "../utils/normalize.js";
import { findClienteWithCredit } from "./clienteCredito.service.js";
import { findProspect } from "./prospect.service.js";

/**
 * El nombre que ya tenemos de este teléfono: el del crédito si es cliente, si no el del prospecto; `null` si ninguno
 * (hay que preguntarlo).
 */
export async function findKnownName(input: AttentionLookupInput): Promise<string | null> {
  const [{ credit }, prospect] = await Promise.all([findClienteWithCredit(input), findProspect(input)]);
  return credit?.nombre?.trim() || prospect?.fullName?.trim() || null;
}

/**
 * Empieza una solicitud nueva (reemplaza la que hubiera): stage de preguntas, estado inicial y el contador de "no
 * entendí" en 0. Devuelve el estado con que empezó.
 */
export async function startAttention(input: AttentionStartInput): Promise<AttentionStatus> {
  const status = firstAttentionStatus(input);
  await writeAttentionRequest({ waId: input.waId, stage: ATTENTION_STAGE, status, name: input.knownName, reason: null, now: new Date() });
  return status;
}

/**
 * Solicitud nueva que entra directo a la cola en espera, con el motivo ya escrito y sin nombre (spec-19: botón del
 * aviso de comprobante rechazado; WD no usa como nombre lo no verificado). Reemplaza la que hubiera, así que también
 * vuelve a entrar si la anterior venció o ya la atendieron.
 */
export async function startQueuedAttention(input: QueuedAttentionStartInput): Promise<void> {
  const reason = input.reason.slice(0, MAX_ATTENTION_REASON_LENGTH);
  await writeAttentionRequest({ waId: input.waId, stage: ASESOR_STAGE, status: "QUEUED", name: null, reason, now: new Date() });
}

/**
 * Escribe una solicitud nueva en una sola operación: el stage, el contador de "no entendí" en 0 y la solicitud. Con
 * motivo ya está en la cola, y desde ahora corre su tiempo de espera (`asesorSince`).
 */
async function writeAttentionRequest(input: AttentionRequestWriteInput): Promise<void> {
  const { stage, status, name, reason, now } = input;
  await Conversation.updateOne(
    { waId: normalizeTo({ waId: input.waId }) },
    {
      $set: {
        stage,
        lastIntent: ATTENTION_INTENT,
        consecutiveUnknown: 0,
        attention: {
          status,
          name,
          reason,
          reasonMessages: reason === null ? 0 : 1,
          requestedAt: now,
          asesorSince: reason === null ? null : now,
          lastPanelReplyAt: null,
          unansweredAt: null
        }
      }
    }
  );
}

/**
 * Pasa la solicitud de `from` a `to` en una sola escritura condicional (solo si sigue en `from` y en ese stage).
 * Una transición no permitida es un error nuestro. `false` si ya no estaba ahí (otro mensaje ganó).
 */
async function moveAttention(input: AttentionMoveInput): Promise<boolean> {
  const { waId, from, to, stage, set } = input;
  if (!isAllowedAttentionTransition({ from, to })) throw new Error(`Transición de atención no permitida: ${from} → ${to}`);
  const result = await Conversation.updateOne(
    { waId: normalizeTo({ waId }), stage, "attention.status": from },
    { $set: { ...set, "attention.status": to } }
  );
  return result.modifiedCount > 0;
}

/** Guarda el nombre y pasa a preguntar el motivo. */
export async function saveAttentionName(input: AttentionNameInput): Promise<boolean> {
  const { waId, name } = input;
  return moveAttention({ waId, from: "ASKING_NAME", to: "ASKING_REASON", stage: ATTENTION_STAGE, set: { "attention.name": name } });
}

/**
 * Primer mensaje del motivo: la conversación entra a la cola (`ASESOR`, el bot se calla y aparece en el panel) como
 * "Escribiendo…", y desde aquí corre su tiempo de espera (`asesorSince`).
 */
export async function startAttentionReason(input: AttentionReasonInput): Promise<boolean> {
  const { waId, text } = input;
  return moveAttention({
    waId,
    from: "ASKING_REASON",
    to: "WRITING",
    stage: ATTENTION_STAGE,
    set: {
      stage: ASESOR_STAGE,
      "attention.reason": text.slice(0, MAX_ATTENTION_REASON_LENGTH),
      "attention.reasonMessages": 1,
      "attention.asesorSince": new Date()
    }
  });
}

/**
 * Suma un mensaje más al motivo mientras la persona escribe, en una sola escritura atómica: solo si sigue escribiendo
 * y no pasó del tope de mensajes; lo que pase del tope de largo se corta. El texto entra como literal (nunca como
 * expresión de Mongo, §24).
 */
export async function appendAttentionReason(input: AttentionReasonInput): Promise<void> {
  const joined = { $concat: [{ $ifNull: ["$attention.reason", ""] }, ATTENTION_REASON_SEPARATOR, { $literal: input.text }] };
  await Conversation.updateOne(
    {
      waId: normalizeTo({ waId: input.waId }),
      stage: ASESOR_STAGE,
      "attention.status": "WRITING",
      "attention.reasonMessages": { $lt: MAX_ATTENTION_REASON_MESSAGES }
    },
    [
      {
        $set: {
          "attention.reason": { $substrCP: [joined, 0, MAX_ATTENTION_REASON_LENGTH] },
          "attention.reasonMessages": { $add: ["$attention.reasonMessages", 1] }
        }
      }
    ],
    { updatePipeline: true }
  );
}

/** "Es todo ✅": la solicitud pasa de "Escribiendo…" a "En espera". */
export async function queueAttention(input: AttentionLookupInput): Promise<boolean> {
  return moveAttention({ waId: input.waId, from: "WRITING", to: "QUEUED", stage: ASESOR_STAGE, set: {} });
}

/**
 * El panel le contestó: guarda cuándo (`lastPanelReplyAt`), si tiene solicitud. Desde ahí vuelve a correr su espera y,
 * si después vence, no queda "Sin contestar".
 */
export async function markPanelReply(input: PanelReplyInput): Promise<void> {
  await Conversation.updateOne(
    { waId: normalizeTo({ waId: input.waId }), attention: { $type: "object" } },
    { $set: { "attention.lastPanelReplyAt": input.now } }
  );
}

/** Suma un "no entendí" seguido (atómico) y devuelve cuántos lleva. */
export async function registerUnknownMessage(input: AttentionLookupInput): Promise<number> {
  const updated = await Conversation.findOneAndUpdate(
    { waId: normalizeTo({ waId: input.waId }) },
    { $inc: { consecutiveUnknown: 1 } },
    { returnDocument: "after", projection: { consecutiveUnknown: 1 } }
  ).lean<UnknownCountLean>();
  return updated?.consecutiveUnknown ?? 1;
}

/** Vuelve a 0 el contador de "no entendí" seguidos (solo escribe si no estaba en 0). */
export async function resetUnknownCount(input: AttentionLookupInput): Promise<void> {
  await Conversation.updateOne({ waId: normalizeTo({ waId: input.waId }), consecutiveUnknown: { $gt: 0 } }, { $set: { consecutiveUnknown: 0 } });
}
