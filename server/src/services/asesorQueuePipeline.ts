// Filtros y actualizaciones de la cola de atención (spec-14 A4a, §15): constructores puros, sin BD. Un solo filtro de
// "vencida" (más de 24 h sin movimiento) lo usan la liberación al llegar un mensaje, el barrido periódico y
// `migrate:asesor`; la misma actualización de liberación también. El filtro de la pestaña (y su proyección) lo usan el
// tablero, su conteo, la ficha y "Atendido".
import type { UpdateWithAggregationPipeline } from "mongoose";
import { ASESOR_STAGE } from "../shared/asesor.constants.js";
import { CONVERSATION_START_STAGE } from "../shared/conversation.constants.js";
import { ASESOR_IDLE_LIMIT_MS } from "../shared/limits.constants.js";
import type { AsesorConversationFilter, AsesorExpiredFilterInput } from "../types/attention.types.js";
import type { NowInput } from "../types/date.types.js";
import { momentBefore } from "../utils/fecha.js";

/**
 * Desde cuándo cuenta la espera: lo más reciente entre la entrada a la cola (`asesorSince`) y la última respuesta del
 * panel (`lastPanelReplyAt`); si no tiene ninguna (cola vieja, sin solicitud), su último mensaje.
 */
const WAITING_REFERENCE = {
  $ifNull: [{ $max: ["$attention.asesorSince", "$attention.lastPanelReplyAt"] }, "$lastUserInteractionAt"]
};

/** La conversación tiene una solicitud de atención (subdocumento `attention`). */
const HAS_REQUEST = { $eq: [{ $type: "$attention" }, "object"] };

/** Nadie del panel contestó desde que entró a la cola (sin respuesta, o la última es de antes). */
const NO_PANEL_REPLY_SINCE_QUEUED = {
  $or: [
    { $eq: [{ $ifNull: ["$attention.lastPanelReplyAt", null] }, null] },
    { $lt: ["$attention.lastPanelReplyAt", "$attention.asesorSince"] }
  ]
};

/** La conversación sigue en la cola (stage ASESOR). */
const IN_QUEUE = { $eq: ["$stage", ASESOR_STAGE] };

/** Conversaciones de la pestaña "Atención personalizada": en la cola o marcadas "Sin contestar". */
export const ATTENTION_TAB_FILTER: AsesorConversationFilter = {
  $or: [{ stage: ASESOR_STAGE }, { "attention.unansweredAt": { $ne: null } }]
};

/**
 * Lo que se lee de cada conversación de la pestaña de atención (sin slots ni nada más): la usan el tablero y la ficha
 * (spec-14 A5a).
 */
export const ATTENTION_CONVERSATION_PROJECTION = { _id: 1, waId: 1, lastUserInteractionAt: 1, attention: 1 } as const;

/** Conversaciones en la cola con más de `ASESOR_IDLE_LIMIT_MS` sin movimiento (ver `WAITING_REFERENCE`). */
export function buildAsesorExpiredFilter(input: AsesorExpiredFilterInput): AsesorConversationFilter {
  const cutoff = momentBefore({ now: input.now, ms: ASESOR_IDLE_LIMIT_MS });
  return {
    stage: ASESOR_STAGE,
    ...(input.onlyRequests ? { attention: { $type: "object" } } : {}),
    $expr: { $lt: [WAITING_REFERENCE, cutoff] }
  };
}

/**
 * Saca de la cola sin mandar mensaje: atención libre y la solicitud sin estado. Si nadie del panel le contestó desde
 * que entró, queda "Sin contestar" (`unansweredAt`) con su nombre y motivo, hasta que alguien apriete "Atendido". La
 * cola vieja, sin solicitud, solo vuelve a la atención libre.
 */
export function buildAsesorReleaseUpdate(input: NowInput): UpdateWithAggregationPipeline {
  const unansweredAt = { $cond: [NO_PANEL_REPLY_SINCE_QUEUED, input.now, null] };
  return [
    {
      $set: {
        stage: CONVERSATION_START_STAGE,
        attention: { $cond: [HAS_REQUEST, { $mergeObjects: ["$attention", { status: null, unansweredAt }] }, "$attention"] }
      }
    }
  ];
}

/**
 * "Atendido" del panel: si sigue en la cola, sale a la atención libre y se borra la solicitud; si estaba "Sin
 * contestar", solo se quita esa marca.
 */
export function buildAttendedUpdate(): UpdateWithAggregationPipeline {
  return [
    {
      $set: {
        stage: { $cond: [IN_QUEUE, CONVERSATION_START_STAGE, "$stage"] },
        attention: { $cond: [IN_QUEUE, null, { $mergeObjects: ["$attention", { unansweredAt: null }] }] }
      }
    }
  ];
}
