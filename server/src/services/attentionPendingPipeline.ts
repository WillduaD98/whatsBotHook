// Pipeline de los mensajes sin responder de la pestaña "Atención personalizada" (spec-14 A6b, §15): constructor puro,
// sin BD. Una sola agregación sobre `Message` para todas las conversaciones: por cada una, sus entrantes posteriores
// (estrictamente) a su referencia; en la cola vieja sin solicitud, posteriores a su último saliente de cualquier tipo
// (excepción escrita en spec-14, "NO PASA A6": en ASESOR el bot no contesta, así que lo saliente es del equipo o el
// aviso de entrada a la cola), revisando solo los últimos `LEGACY_PENDING_WINDOW_MS`. De cada una regresa cuántos son,
// el más viejo y los más nuevos (spec-14 A6c, "Después escribió").
import type { PipelineStage } from "mongoose";
import { LEGACY_PENDING_WINDOW_MS, MAX_PENDING_MESSAGES_LISTED } from "../shared/limits.constants.js";
import type { AttentionPendingPipelineInput, PendingReferenceMatchInput } from "../types/attention.types.js";
import { momentBefore } from "../utils/fecha.js";

/** Dirección de los mensajes que manda la persona (`Message.direction`). */
const INCOMING = "incoming";

/** Dirección de los mensajes que salen hacia la persona (`Message.direction`). */
const OUTGOING = "outgoing";

/** Referencia de la cola vieja sin saliente en la ventana: cuenta todos sus entrantes de la ventana. */
const NO_OUTGOING_YET = new Date(0);

/**
 * Qué mensajes se leen de una conversación. Con referencia: solo sus entrantes posteriores (usa el índice
 * `{ waId, direction, createdAt }`). Cola vieja (`after: null`): todos sus mensajes desde `legacySince`, para hallar su
 * último saliente de cualquier tipo.
 */
function referenceMatch(input: PendingReferenceMatchInput) {
  const { reference, legacySince } = input;
  if (reference.after) return { waId: reference.waId, direction: INCOMING, createdAt: { $gt: reference.after } };
  return { waId: reference.waId, createdAt: { $gte: legacySince } };
}

/** Un entrante del grupo (fecha, tipo, texto y caption), o `null` si es saliente (se descarta después). */
const INCOMING_ENTRY = {
  $cond: [{ $eq: ["$direction", INCOMING] }, { at: "$createdAt", type: "$type", text: "$text", caption: "$caption" }, null]
};

/** Fecha del saliente, o `null` si es entrante (`$max` ignora los `null`). */
const OUTGOING_AT = { $cond: [{ $eq: ["$direction", OUTGOING] }, "$createdAt", null] };

/**
 * Entrantes posteriores (estrictamente) al último saliente leído, de cualquier tipo (cola vieja: excepción de spec-14,
 * "NO PASA A6"); sin saliente leído, todos.
 */
const PENDING_ENTRIES = {
  $filter: {
    input: "$incoming",
    as: "entry",
    cond: {
      $and: [{ $ne: ["$$entry", null] }, { $gt: ["$$entry.at", { $ifNull: ["$lastOutgoingAt", NO_OUTGOING_YET] }] }]
    }
  }
};

/**
 * Stages del aggregate sobre `Message`: una fila por conversación con pendientes (`{ _id: waId, count, oldestAt,
 * messages }`, ver `AttentionPendingRow`; `messages`: los `MAX_PENDING_MESSAGES_LISTED` más nuevos, del más viejo al
 * más nuevo). Las que no tienen no aparecen. `references` no puede venir vacío (`$or: []` no es válido). `now` fija el
 * inicio de la ventana de la cola vieja.
 */
export function buildAttentionPendingPipeline(input: AttentionPendingPipelineInput): PipelineStage[] {
  const legacySince = momentBefore({ now: input.now, ms: LEGACY_PENDING_WINDOW_MS });
  return [
    { $match: { $or: input.references.map((reference) => referenceMatch({ reference, legacySince })) } },
    { $sort: { createdAt: 1 } },
    { $group: { _id: "$waId", lastOutgoingAt: { $max: OUTGOING_AT }, incoming: { $push: INCOMING_ENTRY } } },
    { $project: { pending: PENDING_ENTRIES } },
    {
      $project: {
        count: { $size: "$pending" },
        oldestAt: { $arrayElemAt: ["$pending.at", 0] },
        messages: { $slice: ["$pending", -MAX_PENDING_MESSAGES_LISTED] }
      }
    },
    { $match: { count: { $gt: 0 } } }
  ];
}
